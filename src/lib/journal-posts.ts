import type { Post } from "./content";
import { uxPosts } from "./journal-posts-ux";
import { aiPosts } from "./journal-posts-ai";

/**
 * Journal posts shipped with the code instead of written in the dashboard editor.
 * They are merged into the public journal by getPosts; a database post with the same slug wins.
 */
export const codePosts: Post[] = [
  {
    id: "code-post-ai-attack-7-minutes",
    title: "An AI-assisted attack reached customer records in 7 minutes",
    slug: "ai-assisted-attack-customer-records-7-minutes",
    excerpt:
      "Microsoft traced an attack on an internet provider to an AI hacking framework. What happened, what Microsoft does not claim, and five things to check this week.",
    body: "",
    published: true,
    created_at: "2026-12-03T00:00:00.000Z",
    publish_at: "2026-12-03T00:00:00.000Z",
    updated_at: "2026-12-03T00:00:00.000Z",
    author_name: "UX4U Team",
    seo_title: "AI-assisted attack hit ISP records in 7 minutes: what to do",
    seo_description:
      "Microsoft says attackers used AI frameworks CyberStrikeAI and ARTEX to move from first command to customer data in minutes. What happened and how to protect your servers.",
    focus_keyword: "AI-assisted cyberattack",
    blocks: [
      {
        id: "intro",
        type: "paragraph",
        text: "Microsoft says attackers used an AI hacking framework called CyberStrikeAI against the Linux servers of an internet service provider. About seven minutes after the first command Microsoft could recover, the attacker was querying subscriber records: names, addresses, phone numbers, account IDs, connection locations and network identifiers."
      },
      {
        id: "stat",
        type: "callout",
        text: "**7 minutes** from the first recovered command to customer records. **13 minutes** to web shells on three more servers."
      },
      { id: "whathappened", type: "heading", level: 2, text: "What happened at the internet provider" },
      {
        id: "whathappened1",
        type: "paragraph",
        text: "After the first server, the attacker placed PHP web shells on three neighbouring servers within 13 minutes. When the defenders blocked direct outbound connections, the attacker did not stop. It found another compromised server that could still reach the outside and used it as a relay inside the network. Microsoft linked this case to seven other intrusions run with the same tooling."
      },
      {
        id: "whathappened2",
        type: "paragraph",
        text: "The speed is the point. A person working by hand tries one thing, reads the result and decides what to try next. An AI framework runs that loop in seconds, so the gap between \"someone got in\" and \"someone is reading your database\" shrinks from hours to minutes."
      },
      { id: "artex", type: "heading", level: 2, text: "It is not only one framework" },
      {
        id: "artex1",
        type: "paragraph",
        text: "A week earlier, Microsoft published a report on ARTEX, an open-source agentic AI framework that several threat groups have added to their tools. It named six of them: Storm-0940, Storm-3358, Onyx Sleet, Pearl Sleet, Crystal Typhoon and Salt Typhoon. In Microsoft's naming, Typhoon groups are linked to China and Sleet groups to North Korea. In one case an ARTEX agent went from searching GitHub for client secrets to taking data out of Azure Key Vault in five minutes."
      },
      { id: "caveat", type: "heading", level: 2, text: "What Microsoft does not claim" },
      {
        id: "caveat1",
        type: "paragraph",
        text: "Microsoft says AI assisted parts of these attacks. It also says the evidence does not prove the attacks ran fully on their own, with no person directing them. For the internet provider, Microsoft says the attacker queried customer records. It has not said that data left the network. That caveat matters, and it is worth repeating when you share this story."
      },
      { id: "todo", type: "heading", level: 2, text: "What to do this week" },
      {
        id: "todolist",
        type: "list",
        style: "bullet",
        items: [
          "**Keep secrets out of code and config files.** Database passwords, API keys and cloud credentials belong in a secrets manager, not in a repository or an .env file on the server.",
          "**Rotate after any breach.** Deleting the web shell does not undo stolen keys. Change database and service passwords, replace SSH keys and revoke tokens and sessions.",
          "**Lock down admin panels.** Database tools, hosting panels and dashboards should only be reachable from trusted networks or a VPN, not the open internet.",
          "**Turn on multi-factor authentication** for every account, and phishing-resistant MFA for admins.",
          "**Watch for bursts.** One machine suddenly running many different commands in a few minutes is a strong sign that something automated is at work."
        ]
      },
      {
        id: "todo2",
        type: "paragraph",
        text: "Blocking outbound traffic alone is not enough, as the relay in this case shows. Plan to contain, investigate and recover at the same time."
      },
      {
        id: "faq1",
        type: "faq",
        question: "Did AI run the whole attack on its own?",
        answer: "Microsoft has not shown that. AI frameworks assisted parts of the attacks, but Microsoft says the evidence does not establish complete autonomy."
      },
      {
        id: "faq2",
        type: "faq",
        question: "Was the internet provider's customer data stolen?",
        answer: "Microsoft says the attacker queried subscriber records within about seven minutes. It has not said the data left the provider's network."
      },
      {
        id: "faq3",
        type: "faq",
        question: "What is the first thing a small business should check?",
        answer: "Search your code and server config files for passwords and API keys. Move them to a secrets manager and rotate any that have ever been committed or exposed."
      },
      {
        id: "sourcesrule",
        type: "divider"
      },
      {
        id: "sources",
        type: "paragraph",
        text: "**Sources:** [Threat actors use AI-assisted framework to target Linux systems](https://www.microsoft.com/en-us/security/blog/2026/12/01/threat-actors-use-ai-assisted-framework-to-target-linux-systems-cyberstrike/) (Microsoft Security Blog, 1 December 2026) and [What defenders need to know about ARTEX](https://www.microsoft.com/en-us/security/blog/2026/11/25/what-defenders-need-to-know-artex-agentic-ai-framework-threat-actors-abuse/) (Microsoft Security Blog, 25 November 2026)."
      }
    ]
  },
  ...uxPosts,
  ...aiPosts
];
