<?php

namespace App\Mail;

use App\Models\ScopeChange;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

/**
 * Client scope-change confirmation request (Khoi B, FIX-097,
 * DEC-048 settled default 6): sending a proposal to the client
 * emails every active Portal account of the client record, like
 * the approval reminder, and the proposal waits in the Portal.
 * Rendered in the recipient's locale (vi/en, falling back to en).
 * Internal notes and classification labels never enter the mail.
 */
class ScopeChangeRequestMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public readonly ScopeChange $scopeChange,
        public readonly string $recipientName,
        public readonly string $portalUrl,
        public readonly string $mailLocale = 'en',
    ) {}

    public function envelope(): Envelope
    {
        $subject = trans(
            'mail.scope_change_request.subject',
            ['title' => $this->scopeChange->title],
            $this->mailLocale,
        );

        return new Envelope(subject: $subject);
    }

    public function content(): Content
    {
        return new Content(view: 'emails.scope-change-request');
    }
}
