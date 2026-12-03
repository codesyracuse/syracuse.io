/** Posting to the Slack review channel. */

type Fetch = typeof fetch;

const SLACK_HOOKS = "https://hooks.slack.com/";

/** Only Slack's own webhook addresses are used. */
export function isSlackHook(url: string | undefined): url is string {
  return !!url && url.startsWith(SLACK_HOOKS);
}

/** A Workflow Builder webhook trigger, as opposed to an incoming webhook. */
export function isWorkflowTrigger(url: string): boolean {
  return url.startsWith(SLACK_HOOKS + "triggers/");
}

/**
 * Text from the form, made safe for a Slack message: escaping &, < and >
 * means nobody can sneak in an @channel, a mention or a disguised link.
 */
export function slackSafe(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export async function postToSlack(
  url: string,
  body: Record<string, string>,
  fetchImpl: Fetch
): Promise<boolean> {
  try {
    const res = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) return true;
    console.error(`join: Slack returned ${res.status}`);
    return false;
  } catch (err) {
    console.error("join: Slack request failed", err);
    return false;
  }
}
