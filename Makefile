CC ?= cc
CFLAGS ?= -std=c11 -Wall -Wextra -Wpedantic -O2

BIN_DIR := bin
TARGET := $(BIN_DIR)/device_ctl
SOURCE := native/device_ctl.c
JQUERY := www/vendor/jquery-3.7.1.min.js

.PHONY: all clean setup vendor test test-api

all: $(TARGET)

$(TARGET): $(SOURCE)
	mkdir -p $(BIN_DIR)
	$(CC) $(CFLAGS) -o $@ $<

setup: all vendor

vendor:
	mkdir -p www/vendor
	@if command -v curl >/dev/null 2>&1; then \
		curl -fL https://code.jquery.com/jquery-3.7.1.min.js -o $(JQUERY); \
	elif command -v wget >/dev/null 2>&1; then \
		wget -O $(JQUERY) https://code.jquery.com/jquery-3.7.1.min.js; \
	else \
		echo "curlまたはwgetが必要です" >&2; exit 1; \
	fi

test: all
	rm -f /tmp/embedded-web-control-demo.state
	$(TARGET) status
	$(TARGET) set-level 42
	$(TARGET) start
	$(TARGET) status
	$(TARGET) stop

test-api: all
	sh tests/test_api.sh

clean:
	rm -rf $(BIN_DIR)
	rm -f /tmp/embedded-web-control-demo.state
