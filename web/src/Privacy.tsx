import { Dialog } from "./Dialog";
import type { Session } from "./lib/api";
import { mailLink } from "./lib/feedback";
import { messages } from "./lib/messages";

export type Operator = NonNullable<Session["privacy"]>;

export function MailAddress({ address }: { address: string }) {
  const link = mailLink(address);
  return link === null ? address : <a href={link}>{address}</a>;
}

function Contact({ contact }: { contact: string }) {
  if (/^https?:\/\//.test(contact)) {
    return <a href={contact}>{contact}</a>;
  }
  return <MailAddress address={contact} />;
}

export function PrivacyDialog({
  privacy,
  onClose,
}: {
  privacy: Operator;
  onClose: () => void;
}) {
  const m = messages().privacyPage;
  return (
    <Dialog title={messages().privacy} onClose={onClose}>
      <p>
        {m.responsible} {privacy.operator},{" "}
        <Contact contact={privacy.contact} />.
      </p>
      <h3>{m.read}</h3>
      <p>{m.readText}</p>
      <h3>{m.feedback}</h3>
      <p>
        {m.feedbackText} {privacy.mail && `${m.feedbackMail} `}
        {m.backups}
      </p>
      <h3>{m.signIn}</h3>
      <p>
        {m.signInText} {privacy.mail && `${m.signInMail} `}
        {m.drafts}
      </p>
      <h3>{m.why}</h3>
      <p>{m.whyText}</p>
      <button type="button" onClick={onClose}>
        {messages().close}
      </button>
    </Dialog>
  );
}
