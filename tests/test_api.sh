#!/bin/sh

set -eu

PORT="${TEST_PORT:-18080}"
BASE_URL="http://127.0.0.1:${PORT}/api/device.php"
LOG_FILE="${TMPDIR:-/tmp}/embedded-web-control-demo-php.log"

php -S "127.0.0.1:${PORT}" -t www >"${LOG_FILE}" 2>&1 &
SERVER_PID=$!
trap 'kill "${SERVER_PID}" 2>/dev/null || true' EXIT INT TERM

attempt=0
until curl -sS -o /dev/null "http://127.0.0.1:${PORT}/"; do
    attempt=$((attempt + 1))
    if [ "${attempt}" -ge 20 ]; then
        echo "PHP server did not start" >&2
        exit 1
    fi
    sleep 0.1
done

assert_status() {
    expected=$1
    method=$2
    url=$3
    data=${4-}

    if [ -n "${data}" ]; then
        actual=$(curl -sS -o /dev/null -w '%{http_code}' -X "${method}" -d "${data}" "${url}")
    else
        actual=$(curl -sS -o /dev/null -w '%{http_code}' -X "${method}" "${url}")
    fi

    if [ "${actual}" != "${expected}" ]; then
        echo "expected ${expected}, got ${actual}: ${method} ${url}" >&2
        exit 1
    fi
}

assert_status 200 GET "${BASE_URL}?action=status"
assert_status 405 POST "${BASE_URL}" "action=status"
assert_status 405 GET "${BASE_URL}?action=start"
assert_status 200 POST "${BASE_URL}" "action=start"
assert_status 405 GET "${BASE_URL}?action=set_level&value=42"
assert_status 200 POST "${BASE_URL}" "action=set_level&value=42"
assert_status 400 POST "${BASE_URL}?value=42" "action=set_level"

echo "API method tests passed"
