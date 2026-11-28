<?php
/**
 * Обработчик заявок сайта «Акварель».
 *
 * Принимает POST (JSON или form-data), проверяет данные и отправляет письмо
 * на romalat@ya.ru. Если PHP-mail недоступен, JavaScript переключается на
 * резервный сервис FormSubmit.co и затем на mailto:.
 *
 * Требования: PHP 7.4+, включённая функция mail().
 */

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

const RECIPIENT = 'romalat@ya.ru';

function respond(int $code, array $payload): void
{
    http_response_code($code);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

function text_len(string $value): int
{
    return function_exists('mb_strlen') ? mb_strlen($value, 'UTF-8') : strlen($value);
}

function clean_line(string $value): string
{
    return trim(preg_replace('/[\r\n]+/', ' ', $value) ?? '');
}

function field(array $data, string $key): string
{
    $value = $data[$key] ?? '';
    return is_string($value) ? $value : '';
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    respond(405, ['ok' => false, 'error' => 'method']);
}

$data = $_POST;
$contentType = $_SERVER['CONTENT_TYPE'] ?? '';
if (stripos($contentType, 'application/json') !== false) {
    $raw = file_get_contents('php://input');
    $json = json_decode((string) $raw, true);
    if (is_array($json)) {
        $data = $json;
    }
}

$honey = trim(field($data, '_honey'));
if ($honey !== '') {
    respond(400, ['ok' => false, 'error' => 'spam']);
}

$name = clean_line(field($data, 'name'));
$phone = clean_line(field($data, 'phone'));
$message = trim(field($data, 'message'));
$agree = field($data, 'agree');
$page = clean_line(field($data, 'page'));
$form = clean_line(field($data, 'form') ?: 'site');

if (text_len($name) < 2 || text_len($name) > 100) {
    respond(422, ['ok' => false, 'error' => 'name']);
}

$digits = preg_replace('/\D+/', '', $phone) ?? '';
if (strlen($digits) < 10 || strlen($digits) > 15) {
    respond(422, ['ok' => false, 'error' => 'phone']);
}

if (text_len($message) > 5000) {
    respond(422, ['ok' => false, 'error' => 'message']);
}

if (!in_array($agree, ['1', 'true', 'on', 'yes'], true)) {
    respond(422, ['ok' => false, 'error' => 'agree']);
}

if (text_len($page) > 500) {
    $page = substr($page, 0, 500);
}
if (text_len($form) > 50) {
    $form = substr($form, 0, 50);
}

/* Простое ограничение частоты: не более 8 заявок в час и 1 в 20 секунд с IP. */
$ip = $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
$rateDir = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'akv_forms';
if (!is_dir($rateDir)) {
    @mkdir($rateDir, 0700, true);
}
$rateFile = $rateDir . DIRECTORY_SEPARATOR . hash('sha256', $ip) . '.json';
$now = time();
$hits = [];
if (is_file($rateFile)) {
    $decoded = json_decode((string) @file_get_contents($rateFile), true);
    if (is_array($decoded)) {
        foreach ($decoded as $stamp) {
            if (is_int($stamp) && $stamp > $now - 3600) {
                $hits[] = $stamp;
            }
        }
    }
}
if (count($hits) >= 8) {
    respond(429, ['ok' => false, 'error' => 'rate']);
}
if ($hits && max($hits) > $now - 20) {
    respond(429, ['ok' => false, 'error' => 'rate']);
}
$hits[] = $now;
@file_put_contents($rateFile, json_encode($hits), LOCK_EX);

$subject = 'Заявка с сайта Акварель — ' . $name;
$subjectEncoded = '=?UTF-8?B?' . base64_encode($subject) . '?=';

$body = "Заявка с сайта Акварель\n\n"
    . "Имя: {$name}\n"
    . "Телефон: {$phone}\n"
    . ($message !== '' ? "Задача: {$message}\n" : '')
    . "Согласие на обработку персональных данных: да\n"
    . "Форма: {$form}\n"
    . "Страница: " . ($page !== '' ? $page : '-') . "\n"
    . 'Дата: ' . date('d.m.Y H:i:s') . "\n"
    . "IP: {$ip}\n"
    . 'User-Agent: ' . clean_line((string) ($_SERVER['HTTP_USER_AGENT'] ?? '-')) . "\n";

$host = strtolower((string) ($_SERVER['HTTP_HOST'] ?? ''));
$host = preg_replace('/[^a-z0-9.\-]/', '', $host) ?? '';
if ($host === '' || strpos($host, '.') === false) {
    $host = 'akvarelmeb.ru';
}
$from = 'no-reply@' . $host;

$headers = [
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: 8bit',
    'From: Akvarel Site <' . $from . '>',
    'Reply-To: ' . $from,
    'X-Mailer: PHP/' . phpversion(),
];

$ok = @mail(RECIPIENT, $subjectEncoded, $body, implode("\r\n", $headers), '-f' . $from);
if (!$ok) {
    $ok = @mail(RECIPIENT, $subjectEncoded, $body, implode("\r\n", $headers));
}

if (!$ok) {
    respond(500, ['ok' => false, 'error' => 'mail']);
}

respond(200, ['ok' => true]);
