import React from "react";

export function TermsOfService() {
  return (
    <React.Fragment>
      <div className="page-heading">
        <div>
          <p className="eyebrow">TheDigitalCardBox</p>
          <h1>Terms of Service</h1>
        </div>
      </div>
      <article className="panel reading-width">
        <p>
          Share only words and images that you have permission to use. Keep
          payment credentials, financial documents and sensitive personal
          information out of notes.
        </p>
        <h2>Personal Card email terms</h2>
        <p>We email requested verification codes and transactional card updates. Send a personal card only to someone you know who has agreed to receive it. Recipients can stop future card emails using the preferences on the private card.</p>
        <h2>SMS Terms</h2>
        <p>
          TheDigitalCardBox sends requested verification codes, card updates and
          one-time cards and event invitations. Send only to people who have
          agreed. Each recipient gets one message per send. Verification codes
          are sent on request. Message and data rates may apply.
        </p>
        <p>Reply STOP to opt out or HELP for help. You can also <a href="/contact">contact TheDigitalCardBox</a>. Carriers are not liable for any delayed or undelivered messages. See our <a href="/privacy">privacy policy</a>.</p>
        <h2>Gift services and refunds</h2>
        <p>
          A premium-card refund covers the platform purchase. Gift money stays
          with the external payment service and its own refund process. A guest
          report or an app handoff does not verify receipt. The host checks their
          own payment service before marking a gift as received.
        </p>
        <p><a className="secondary" href="/contact">Get in touch</a></p>
      </article>
    </React.Fragment>
  );
}
