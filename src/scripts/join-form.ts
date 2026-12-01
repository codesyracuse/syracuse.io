/**
 * The /join form. Fills in the browser's time zone and how long the visitor
 * spent on the form (both checked on the server), pre-ticks a box when a link
 * says what they came for (/join?want=slack or ?want=email), then submits in
 * the background and shows the server's answer.
 *
 * Without JavaScript the form still posts to /api/join, which redirects to
 * /join/thanks.
 */
declare global {
  interface Window {
    turnstile?: { reset: (widget?: string | HTMLElement) => void };
  }
}

const loadedAt = performance.now();

document
  .querySelectorAll<HTMLFormElement>("form[data-join-form]")
  .forEach((form) => {
    const set = (name: string, value: string) => {
      const el = form.elements.namedItem(name);
      if (el instanceof HTMLInputElement) el.value = value;
    };
    const box = (name: string) => {
      const el = form.elements.namedItem(name);
      return el instanceof HTMLInputElement ? el : null;
    };

    try {
      set("tz", Intl.DateTimeFormat().resolvedOptions().timeZone ?? "");
    } catch {
      /* no time zone means the request is reviewed by hand */
    }

    const want = new URLSearchParams(location.search).get("want");
    if (want === "slack") box("slack")?.setAttribute("checked", "");
    if (want === "email") box("newsletter")?.setAttribute("checked", "");

    const status = form.querySelector<HTMLElement>("[data-join-status]");
    const button = form.querySelector<HTMLButtonElement>("button[type=submit]");

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (status) status.textContent = "";

      const slack = box("slack")?.checked;
      const newsletter = box("newsletter")?.checked;
      if (!slack && !newsletter) {
        if (status) status.textContent = "Pick the Slack, the email, or both.";
        return;
      }

      set("elapsed", String(Math.round(performance.now() - loadedAt)));
      if (button) button.disabled = true;

      let ok = false;
      let message = "";
      try {
        const res = await fetch(form.action, {
          method: "POST",
          body: new FormData(form),
          headers: { Accept: "application/json" },
        });
        ({ ok, message } = (await res.json()) as {
          ok: boolean;
          message: string;
        });
      } catch {
        message =
          "Something went wrong sending that. Try again, or email hi@syracuse.io.";
      }

      if (!ok) {
        if (status) status.textContent = message;
        if (button) button.disabled = false;
        window.turnstile?.reset();
        return;
      }

      document.dispatchEvent(
        new CustomEvent("syracuse:track", {
          detail: {
            name: "join_signup",
            params: {
              slack: String(!!slack),
              newsletter: String(!!newsletter),
            },
          },
        })
      );
      if (newsletter) {
        document.dispatchEvent(
          new CustomEvent("syracuse:track", {
            detail: { name: "email_signup" },
          })
        );
      }

      const done = document.createElement("p");
      done.setAttribute("role", "status");
      done.className = "text-lg font-bold";
      done.textContent = message;
      form.replaceChildren(done);
    });
  });

export {};
