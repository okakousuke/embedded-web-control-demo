#define _POSIX_C_SOURCE 200809L

#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/file.h>
#include <sys/stat.h>
#include <time.h>
#include <unistd.h>

#define DEFAULT_STATE_FILE "/tmp/embedded-web-control-demo.state"

typedef struct {
  int running;
  int level;
  long updated_at;
} DeviceState;

static const char *state_file_path(void) {
  const char *path = getenv("DEVICE_DEMO_STATE");

  return (path != NULL && path[0] != '\0') ? path : DEFAULT_STATE_FILE;
}

static void state_default(DeviceState *state) {
  state->running = 0;
  state->level = 0;
  state->updated_at = (long)time(NULL);
}

static int state_open_locked(void) {
  int fd = open(state_file_path(), O_RDWR | O_CREAT, S_IRUSR | S_IWUSR);

  if (fd < 0) {
    return -1;
  }
  if (flock(fd, LOCK_EX) != 0) {
    close(fd);
    return -1;
  }
  return fd;
}

static int state_save(int fd, const DeviceState *state);

static int state_load(int fd, DeviceState *state) {
  char buffer[128];
  ssize_t length;
  int running;
  int level;
  long updated_at;

  if (lseek(fd, 0, SEEK_SET) < 0) {
    return -1;
  }
  length = read(fd, buffer, sizeof(buffer) - 1U);
  if (length < 0) {
    return -1;
  }
  if (length == 0) {
    state_default(state);
    return state_save(fd, state);
  }

  buffer[length] = '\0';
  if (sscanf(buffer, "running=%d\nlevel=%d\nupdated_at=%ld", &running, &level,
             &updated_at) != 3) {
    errno = EINVAL;
    return -1;
  }
  if ((running != 0 && running != 1) || level < 0 || level > 100) {
    errno = EINVAL;
    return -1;
  }

  state->running = running;
  state->level = level;
  state->updated_at = updated_at;
  return 0;
}

static int state_save(int fd, const DeviceState *state) {
  char buffer[128];
  int length =
      snprintf(buffer, sizeof(buffer), "running=%d\nlevel=%d\nupdated_at=%ld\n",
               state->running, state->level, state->updated_at);

  if (length < 0 || (size_t)length >= sizeof(buffer)) {
    errno = EOVERFLOW;
    return -1;
  }
  if (ftruncate(fd, 0) != 0 || lseek(fd, 0, SEEK_SET) < 0) {
    return -1;
  }
  if (write(fd, buffer, (size_t)length) != length) {
    return -1;
  }
  return fsync(fd);
}

static void print_json(const DeviceState *state) {
  printf("{\"ok\":true,\"running\":%s,\"level\":%d,"
         "\"updated_at\":%ld}\n",
         state->running ? "true" : "false", state->level, state->updated_at);
}

static void print_usage(const char *program) {
  fprintf(stderr, "Usage: %s status | start | stop | set-level 0..100\n",
          program);
}

static int parse_level(const char *text, int *value) {
  char *end = NULL;
  long parsed;

  errno = 0;
  parsed = strtol(text, &end, 10);
  if (errno != 0 || end == text || *end != '\0' || parsed < 0 || parsed > 100) {
    return -1;
  }
  *value = (int)parsed;
  return 0;
}

int main(int argc, char **argv) {
  DeviceState state;
  int fd;
  int changed = 0;

  if (argc < 2) {
    print_usage(argv[0]);
    return 2;
  }

  fd = state_open_locked();
  if (fd < 0) {
    perror("state_open_locked");
    return 3;
  }
  if (state_load(fd, &state) != 0) {
    perror("state_load");
    flock(fd, LOCK_UN);
    close(fd);
    return 4;
  }

  if (strcmp(argv[1], "status") == 0 && argc == 2) {
    /* 読み出しのみ。 */
  } else if (strcmp(argv[1], "start") == 0 && argc == 2) {
    state.running = 1;
    changed = 1;
  } else if (strcmp(argv[1], "stop") == 0 && argc == 2) {
    state.running = 0;
    changed = 1;
  } else if (strcmp(argv[1], "set-level") == 0 && argc == 3) {
    if (parse_level(argv[2], &state.level) != 0) {
      fprintf(stderr, "level must be an integer from 0 to 100\n");
      flock(fd, LOCK_UN);
      close(fd);
      return 2;
    }
    changed = 1;
  } else {
    print_usage(argv[0]);
    flock(fd, LOCK_UN);
    close(fd);
    return 2;
  }

  if (changed) {
    state.updated_at = (long)time(NULL);
    if (state_save(fd, &state) != 0) {
      perror("state_save");
      flock(fd, LOCK_UN);
      close(fd);
      return 5;
    }
  }

  print_json(&state);
  flock(fd, LOCK_UN);
  close(fd);
  return 0;
}
