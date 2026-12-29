<!DOCTYPE html>
<html lang="{{ $mailLocale }}">
<body>
    <p>{{ __('mail.scope_change_request.greeting', ['name' => $recipientName], $mailLocale) }}</p>
    <p>{{ __('mail.scope_change_request.body', [
        'title' => $scopeChange->title,
        'project' => $scopeChange->project?->name,
        'agency' => $scopeChange->agency?->name,
    ], $mailLocale) }}</p>
    <p><a href="{{ $portalUrl }}">{{ __('mail.scope_change_request.action', [], $mailLocale) }}</a></p>
    <p>— {{ $scopeChange->agency?->name }} {{ __('mail.scope_change_request.signoff', [], $mailLocale) }}</p>
</body>
</html>
