import { Dialog } from "./Dialog";
import type { Session } from "./lib/api";
import { mailLink } from "./lib/feedback";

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
  return (
    <Dialog title="Privacy" onClose={onClose}>
      <p>
        Responsible for this site: {privacy.operator},{" "}
        <Contact contact={privacy.contact} />.
      </p>
      <h3>When you read</h3>
      <p>
        You need no account. There are no cookies for readers, no statistics and
        no content from other servers. The width of the panels and the contact
        that you write in a message are saved in your browser. Your browser
        sends its IP address, because the server needs it for the answer. The
        app does not store it.
      </p>
      <h3>When you send feedback</h3>
      <p>
        The server stores your text, the time, the note that it is about, and
        your contact if you write one. The contact is optional; the editors use
        it only to answer you. The server does not store your IP address. The
        address stays in memory for about an hour, to limit the number of
        messages. Only the editors of this site read your message. They delete
        it when they are done with it, at the latest after 12 months.{" "}
        {privacy.mail &&
          "They also get it by e-mail, and delete that copy at the same time. "}{" "}
        Backups can keep it for 30 more days. Please write no personal data that
        is not necessary.
      </p>
      <h3>When you sign in to suggest or edit</h3>
      <p>
        You sign in with GitHub. Your GitHub name and number are in a cookie in
        your browser for 30 days, or until you sign out. Your changes are in a
        draft on the server, with your GitHub name and number, until they are
        published, rejected or discarded. The editors read a draft only after
        you send it for review.{" "}
        {privacy.mail &&
          "They then get an e-mail with your GitHub name and your message. "}{" "}
        A draft that you do not touch for 12 months is deleted. Published
        changes are public in the history of the project on GitHub, with your
        GitHub name. They stay there.
      </p>
      <h3>Why, and your rights</h3>
      <p>
        The reason is the legitimate interest to run this site and to correct
        its mistakes (Art. 6(1)(f) GDPR). You can ask what is stored about you,
        have it corrected or deleted, and object to its use: write to the
        address above. You can also complain to a data protection authority.
      </p>
      <button type="button" onClick={onClose}>
        Close
      </button>
    </Dialog>
  );
}
