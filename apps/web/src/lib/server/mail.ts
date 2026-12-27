import "server-only";

export type Mail = { to: string; subject: string; text: string; /** Repeats with this key send once. */ key: string };
export type SendMail = (mail: Mail) => Promise<void>;

export const resend = (apiKey: string, from: string): SendMail => async ({ to, subject, text, key }) => {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
      "idempotency-key": key,
    },
    body: JSON.stringify({ from, to: [to], subject, text }),
  });
  if (!response.ok) throw new Error(`Resend failed with ${response.status}`);
};
