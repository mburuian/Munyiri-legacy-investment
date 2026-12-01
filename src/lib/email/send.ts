// src/lib/email/send.ts
// SERVER-ONLY. Email wrapper. Currently logs to console + DB.
// To enable real email later: set RESEND_API_KEY or SENDGRID_API_KEY in .env.local.
import { supabaseAdmin } from '../../lib/supabase/server';

export interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  text?: string;
  templateType?: string;
  metadata?: Record<string, unknown>;
}

export async function sendEmail(payload: EmailPayload): Promise<{ ok: boolean; error?: string }> {
  const provider = process.env.RESEND_API_KEY
    ? 'resend'
    : process.env.SENDGRID_API_KEY
    ? 'sendgrid'
    : 'none';

  // Log every outgoing email in Supabase for auditing
  if (supabaseAdmin) {
    await supabaseAdmin.from('email_log').insert({
      recipient: payload.to,
      subject: payload.subject,
      template_type: payload.templateType ?? 'generic',
      provider,
      status: 'attempted',
      metadata: payload.metadata ?? {},
    }).then(({ error }) => {
      if (error) console.error('[email] log failed:', error);
    });
  }

  if (provider === 'none') {
    console.log('═══════════════════════════════════════════════════════');
    console.log('📧 EMAIL (stub — no provider configured)');
    console.log('To:', payload.to);
    console.log('Subject:', payload.subject);
    console.log('Body:');
    console.log(payload.text ?? payload.html);
    console.log('═══════════════════════════════════════════════════════');
    return { ok: true };
  }

  if (provider === 'resend') {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM || 'noreply@munyiri-legacy.com',
          to: payload.to,
          subject: payload.subject,
          html: payload.html,
          text: payload.text,
        }),
      });
      if (!res.ok) {
        const err = await res.text();
        return { ok: false, error: err };
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Send failed' };
    }
  }

  return { ok: false, error: 'Unknown email provider' };
}