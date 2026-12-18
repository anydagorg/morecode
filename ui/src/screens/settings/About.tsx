import { Row, Section } from "./parts";

/** About: the version running, and where the progress is kept. */
export function About({ version }: { version: string | null }) {
  return (
    <Section id="about" title="About">
      <Row
        title={version === null ? "MoreCode" : `MoreCode ${version}`}
        note="Progress is saved on this computer only. Nothing is sent anywhere."
      />
    </Section>
  );
}
