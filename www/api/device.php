<?php

/*
 * 教材用APIです。認証・TLS・CSRF対策は含みません。
 * 信頼できるローカル環境以外へ公開しないでください。
 */

header('Content-Type: application/json; charset=UTF-8');
header('Cache-Control: no-store');

function fail_response($status, $message)
{
    http_response_code($status);
    echo json_encode(array(
        'ok' => false,
        'error' => $message
    ));
    exit;
}

function request_value($name, $default, $method)
{
    if ($method === 'POST' && isset($_POST[$name])) {
        return $_POST[$name];
    }
    if ($method === 'GET' && isset($_GET[$name])) {
        return $_GET[$name];
    }
    return $default;
}

$method = isset($_SERVER['REQUEST_METHOD'])
    ? strtoupper($_SERVER['REQUEST_METHOD'])
    : '';

if ($method !== 'GET' && $method !== 'POST') {
    header('Allow: GET, POST');
    fail_response(405, 'method not allowed');
}

$action = request_value('action', 'status', $method);

if (($action === 'status' && $method !== 'GET')
    || ($action !== 'status' && $method !== 'POST')) {
    header('Allow: ' . ($action === 'status' ? 'GET' : 'POST'));
    fail_response(405, 'method not allowed for action');
}

$binary = realpath(__DIR__ . '/../../bin/device_ctl');
if ($binary === false || !is_executable($binary)) {
    fail_response(503, 'device_ctl is not built or executable');
}

$command = escapeshellarg($binary);

if ($action === 'status') {
    $command .= ' status';
} elseif ($action === 'start') {
    $command .= ' start';
} elseif ($action === 'stop') {
    $command .= ' stop';
} elseif ($action === 'set_level') {
    $raw_level = request_value('value', '', $method);
    $level = filter_var($raw_level, FILTER_VALIDATE_INT, array(
        'options' => array('min_range' => 0, 'max_range' => 100)
    ));
    if ($level === false) {
        fail_response(400, 'value must be an integer from 0 to 100');
    }
    $command .= ' set-level ' . (string)$level;
} else {
    fail_response(400, 'unknown action');
}

$output = array();
$exit_code = 0;
exec($command . ' 2>&1', $output, $exit_code);

if ($exit_code !== 0) {
    error_log('device_ctl failed: ' . implode("\n", $output));
    fail_response(500, 'device operation failed');
}

$json = implode("\n", $output);
$decoded = json_decode($json, true);
if (!is_array($decoded) || !isset($decoded['ok'])) {
    fail_response(502, 'device_ctl returned an invalid response');
}

echo $json;
