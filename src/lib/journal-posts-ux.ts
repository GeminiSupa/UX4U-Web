import type { Post } from "./content";

/** Usability articles by Omer Farooq. Every figure here links to its public source at the end of each post. */
export const uxPosts: Post[] = [
  {
    id: "code-post-website-usability-2026",
    title: "Website usability in 2026: a practical checklist",
    slug: "website-usability-checklist-2026",
    excerpt:
      "A visitor should know from the first screen whether a site is for them and what to do next. A practical checklist for the first screen, navigation, speed, forms, accessibility and AI chat, and how to test it with five people.",
    body: "",
    published: true,
    created_at: "2026-12-11T08:00:00.000Z",
    publish_at: "2026-12-11T08:00:00.000Z",
    updated_at: "2026-12-11T08:00:00.000Z",
    author_name: "Omer Farooq",
    seo_title: "Website usability checklist for 2026",
    seo_description:
      "A practical website usability checklist for 2026: the first screen, navigation, Core Web Vitals, forms, WCAG 2.2 accessibility, AI chat and testing with five users.",
    focus_keyword: "website usability",
    blocks: [
      {
        id: "intro",
        type: "paragraph",
        text: "A website is usable when a visitor can do what they came for without having to think about the website. They find the price, book the call, read the policy or buy the product, and leave without a moment of \"where do I click?\". Everything else, from the colours to the animations, matters less than that."
      },
      {
        id: "intro2",
        type: "paragraph",
        text: "This is the checklist we use at UX4U before a site goes live, and when a client tells us their traffic is fine but nobody gets in touch."
      },
      {
        id: "callout",
        type: "callout",
        text: "**Usability in one line:** can a first-time visitor finish the main task quickly, without mistakes, and want to come back? Nielsen Norman Group breaks that into five parts: learnability, efficiency, memorability, errors and satisfaction."
      },
      { id: "h-first", type: "heading", level: 2, text: "The first screen answers three questions" },
      {
        id: "first1",
        type: "paragraph",
        text: "Before anyone scrolls, the top of the page should answer: **what is this, is it for me, and what do I do next?** A headline that names the offer in plain words, one line on who it is for, and one clear primary button do more than a slider of brand photos."
      },
      {
        id: "first2",
        type: "list",
        style: "bullet",
        items: [
          "**Say what you do, not what you believe.** \"Accounting software for clinics\" beats \"Empowering the future of care\".",
          "**One primary action.** If there are four buttons of equal weight, there is no primary action.",
          "**Show proof near the claim.** A real project, a screenshot or a short case study next to the headline, not buried at the bottom."
        ]
      },
      { id: "h-nav", type: "heading", level: 2, text: "Navigation people do not have to learn" },
      {
        id: "nav1",
        type: "paragraph",
        text: "Visitors arrive with habits formed on every other site they use. Jakob Nielsen calls this out in his heuristics: users prefer your site to work the same way as the sites they already know. Logo top left linking home, menu across the top or behind a clear menu button on mobile, contact in the corner. Novel navigation is a cost the visitor pays."
      },
      {
        id: "nav2",
        type: "list",
        style: "bullet",
        items: [
          "**Label menu items with the words visitors use.** \"Pricing\", not \"Investment\". \"Services\", not \"Capabilities\".",
          "**Keep the top level short.** Five to seven items is plenty; group the rest.",
          "**Show where people are.** Highlight the current page and use breadcrumbs on deeper pages.",
          "**Add search once you have more than a few dozen pages,** and make it forgive typos."
        ]
      },
      { id: "h-speed", type: "heading", level: 2, text: "Speed is part of usability" },
      {
        id: "speed1",
        type: "paragraph",
        text: "A slow page is an unusable page, especially on a mid-range phone on mobile data. Google measures this with Core Web Vitals, which also feed into search ranking. Since March 2024, responsiveness is measured with **Interaction to Next Paint (INP)**, which replaced First Input Delay."
      },
      {
        id: "speed2",
        type: "list",
        style: "bullet",
        items: [
          "**Largest Contentful Paint (LCP):** the main content appears within 2.5 seconds.",
          "**Interaction to Next Paint (INP):** the page responds to taps and clicks within 200 milliseconds.",
          "**Cumulative Layout Shift (CLS):** below 0.1, so buttons do not jump as images and ads load."
        ]
      },
      {
        id: "speed3",
        type: "paragraph",
        text: "Google counts a page as good when 75% of real visits meet these targets. The usual fixes are dull and effective: compress and size images, load fonts properly, cut third-party scripts you no longer use, and reserve space for anything that loads late."
      },
      { id: "h-forms", type: "heading", level: 2, text: "Forms are where sites lose money" },
      {
        id: "forms1",
        type: "paragraph",
        text: "The contact form, the checkout and the sign-up are the moments that pay for the website, and they are where most friction hides."
      },
      {
        id: "forms2",
        type: "list",
        style: "bullet",
        items: [
          "**Ask only what you need now.** Every extra field is a reason to leave. You can ask for the company size on the first call.",
          "**Labels above fields, not placeholder text** that disappears as soon as someone starts typing.",
          "**Use the right input types** so phones show the number pad for phone numbers and the @ key for email.",
          "**Explain errors next to the field,** in plain words, and keep what the visitor already typed.",
          "**Allow paste and password managers.** WCAG 2.2 now asks that logging in does not depend on memorising or retyping a password."
        ]
      },
      { id: "h-a11y", type: "heading", level: 2, text: "Accessibility is usability for everyone" },
      {
        id: "a11y1",
        type: "paragraph",
        text: "Accessible sites are easier for everyone: someone holding a baby, reading in bright sun, or using a cracked phone screen. The current standard is **WCAG 2.2**, published by the W3C in October 2023. In Europe, the European Accessibility Act has applied to many online shops and services since June 2025, and in the US accessibility claims are often brought under the ADA."
      },
      {
        id: "a11y2",
        type: "list",
        style: "bullet",
        items: [
          "**Text contrast of at least 4.5:1** against its background for normal-size text.",
          "**Tap targets at least 24 by 24 CSS pixels,** or with enough space around them (WCAG 2.2, 2.5.8).",
          "**Everything works with a keyboard,** and the focused element is always visible and not hidden behind a sticky header.",
          "**Real text for images that carry meaning,** and captions for videos.",
          "**Do not make people enter the same information twice** in one process."
        ]
      },
      { id: "h-content", type: "heading", level: 2, text: "Write for scanning" },
      {
        id: "content1",
        type: "paragraph",
        text: "People scan pages before they read them. Short paragraphs, headings that say something, bullet points for lists, and the important word at the start of each line make a page faster to use. Put prices, timelines and what happens next where people expect them, not behind a \"contact us for details\" wall."
      },
      { id: "h-ai", type: "heading", level: 2, text: "If you add an AI chat, make it useful" },
      {
        id: "ai1",
        type: "paragraph",
        text: "AI assistants on websites are now common, and a bad one is worse than none. A chat window that blocks the page, cannot answer basic questions, or traps people in a loop is a usability failure with a friendly face."
      },
      {
        id: "ai2",
        type: "list",
        style: "bullet",
        items: [
          "**Ground answers in your own pages and documents,** and link to the source so visitors can check.",
          "**Always offer a way to reach a person,** by email, form or WhatsApp.",
          "**Do not open it automatically** over the content people came to read.",
          "**Say clearly that it is an AI assistant,** and what it can and cannot do."
        ]
      },
      { id: "h-test", type: "heading", level: 2, text: "Test with five people, not fifty" },
      {
        id: "test1",
        type: "paragraph",
        text: "You do not need a lab. Nielsen Norman Group's long-standing advice is that a round of testing with about five users finds most of the problems, and that several small rounds beat one big study. Give each person one realistic task, such as \"find out how much a logo costs and ask for a quote\", watch without helping, and note where they hesitate."
      },
      {
        id: "test2",
        type: "list",
        style: "number",
        items: [
          "Pick the three tasks that matter most to the business.",
          "Watch five people try them, on their own phones if possible.",
          "Fix the problems that more than one person hit.",
          "Repeat with five new people after the fixes."
        ]
      },
      {
        id: "test3",
        type: "paragraph",
        text: "Between rounds, analytics and session recordings (with consent) show where people drop off. They tell you *where* there is a problem; watching people tells you *why*."
      },
      { id: "h-check", type: "heading", level: 2, text: "The short checklist" },
      {
        id: "checklist",
        type: "list",
        style: "bullet",
        items: [
          "The first screen says what you do, for whom, and the next step.",
          "Navigation uses familiar patterns and the visitor's words.",
          "LCP under 2.5 s, INP under 200 ms, CLS under 0.1 on real phones.",
          "Forms ask for the minimum and explain errors next to the field.",
          "WCAG 2.2 AA basics: contrast, keyboard, focus, target size, alt text.",
          "Pages are written for scanning, with prices and next steps visible.",
          "Any AI chat cites sources and offers a human.",
          "Five people have tried the main tasks, and you fixed what they hit."
        ]
      },
      {
        id: "faq1",
        type: "faq",
        question: "What is website usability?",
        answer: "Website usability is how easily visitors can find what they need and finish a task, such as buying, booking or getting in touch, without confusion or mistakes. Nielsen Norman Group describes it through learnability, efficiency, memorability, errors and satisfaction."
      },
      {
        id: "faq2",
        type: "faq",
        question: "Does usability affect SEO?",
        answer: "Yes, in several ways. Page experience signals such as Core Web Vitals feed into Google ranking, clear structure helps search engines and AI assistants understand the page, and visitors who find what they need are more likely to stay, return and link to you."
      },
      {
        id: "faq3",
        type: "faq",
        question: "How many users do I need for a usability test?",
        answer: "About five per round finds most problems, according to Nielsen Norman Group. Run several small rounds and fix issues between them rather than one large study."
      },
      {
        id: "faq4",
        type: "faq",
        question: "What is the difference between usability and accessibility?",
        answer: "Usability is how easy a site is for its visitors in general; accessibility makes sure people with disabilities can use it too, for example with a screen reader or keyboard. In practice, most accessibility fixes make the site easier for everyone."
      },
      { id: "srcrule", type: "divider" },
      {
        id: "sources",
        type: "paragraph",
        text: "**Sources:** [Usability 101](https://www.nngroup.com/articles/usability-101-introduction-to-usability/) and [10 usability heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/) (Nielsen Norman Group); [Why you only need to test with 5 users](https://www.nngroup.com/articles/why-you-only-need-to-test-with-5-users/) (Nielsen Norman Group); [Web Vitals](https://web.dev/articles/vitals) (Google); [Web Content Accessibility Guidelines 2.2](https://www.w3.org/TR/WCAG22/) (W3C)."
      }
    ]
  },
  {
    id: "code-post-mobile-app-usability-2026",
    title: "Mobile app usability in 2026: what users notice in the first minute",
    slug: "mobile-app-usability-2026",
    excerpt:
      "An app has to prove itself in the first minute, or it gets deleted. Onboarding, thumb reach, platform conventions, sign-in, permissions, accessibility and performance: what to get right and how to test it.",
    body: "",
    published: true,
    created_at: "2026-12-11T07:00:00.000Z",
    publish_at: "2026-12-11T07:00:00.000Z",
    updated_at: "2026-12-11T07:00:00.000Z",
    author_name: "Omer Farooq",
    seo_title: "Mobile app usability in 2026: a practical guide",
    seo_description:
      "Mobile app usability for 2026: onboarding, tap targets, iOS and Android conventions, passkeys, permissions, accessibility, crash rates and how to test with real users.",
    focus_keyword: "mobile app usability",
    blocks: [
      {
        id: "intro",
        type: "paragraph",
        text: "An app gets less patience than a website. Someone installed it on purpose, opened it with a task in mind, and will delete it the moment it gets in the way. Usability on mobile is about the first minute: can a new user get to the thing they came for, with one thumb, on a small screen, while doing something else?"
      },
      {
        id: "intro2",
        type: "paragraph",
        text: "Here is what we check at UX4U when we design or review an iOS or Android app, from the first launch to the store reviews."
      },
      {
        id: "callout",
        type: "callout",
        text: "**The first-minute test:** a new user opens the app, understands what it is for, and finishes one real task before they are asked to sign up, allow notifications or watch a tour."
      },
      { id: "h-onboard", type: "heading", level: 2, text: "Onboarding: get out of the way" },
      {
        id: "onboard1",
        type: "paragraph",
        text: "Long tours and five-screen carousels are mostly skipped. The best onboarding is a first screen that is already useful."
      },
      {
        id: "onboard2",
        type: "list",
        style: "bullet",
        items: [
          "**Let people look around before they sign up** whenever the product allows it.",
          "**Teach in context.** Show a hint the first time someone reaches a feature, not all features on day one.",
          "**Ask for permissions when they are needed,** with a sentence on why. A camera request makes sense when someone taps \"Scan\", not at launch.",
          "**Save progress.** If someone leaves halfway through setup, bring them back to the same step."
        ]
      },
      { id: "h-thumb", type: "heading", level: 2, text: "Design for one thumb" },
      {
        id: "thumb1",
        type: "paragraph",
        text: "Most phone use happens with one hand, and screens keep getting taller. The top corners are the hardest place to reach, which is exactly where many apps put their main actions."
      },
      {
        id: "thumb2",
        type: "list",
        style: "bullet",
        items: [
          "**Put frequent actions in the lower half** of the screen: tab bars, primary buttons, and bottom sheets instead of top menus.",
          "**Make tap targets big enough.** Apple recommends at least 44 by 44 points and Material Design at least 48 by 48 dp, with space between them.",
          "**Keep destructive actions away from common ones,** and ask for confirmation or offer undo."
        ]
      },
      { id: "h-platform", type: "heading", level: 2, text: "Follow the platform, not just your brand" },
      {
        id: "platform1",
        type: "paragraph",
        text: "iOS and Android users have different habits, and both platforms changed their visual language recently: Apple introduced **Liquid Glass** with iOS 26 in 2025, and Google introduced **Material 3 Expressive** the same year. Adopt the new look where it helps, but keep text readable over translucent surfaces and do not let style hide controls."
      },
      {
        id: "platform2",
        type: "list",
        style: "bullet",
        items: [
          "**Navigation:** a tab bar or navigation bar for three to five main destinations, as both Apple and Material recommend.",
          "**Back behaves as expected:** the edge swipe on iOS, and the system back gesture with predictive back on Android.",
          "**Use native controls** for date pickers, sharing, and settings where possible. They come with accessibility and familiarity built in.",
          "**Respect system settings** for dark mode, text size and reduced motion."
        ]
      },
      { id: "h-signin", type: "heading", level: 2, text: "Sign-in without the pain" },
      {
        id: "signin1",
        type: "paragraph",
        text: "Passwords are one of the main reasons people abandon an app at the door. Both iOS and Android now support **passkeys**, which let users sign in with Face ID, a fingerprint or the screen lock, and cannot be phished like passwords."
      },
      {
        id: "signin2",
        type: "list",
        style: "bullet",
        items: [
          "Offer passkeys, and Sign in with Apple or Google, alongside email.",
          "Mark fields correctly so the keyboard and autofill work, including one-time codes from SMS or email.",
          "Keep people signed in on their own device unless the data is sensitive."
        ]
      },
      { id: "h-notify", type: "heading", level: 2, text: "Notifications are a privilege" },
      {
        id: "notify1",
        type: "paragraph",
        text: "On iOS, and on Android since version 13, apps must ask before sending notifications. If you ask at launch, many people say no and rarely change it later. Ask after the user has done something where a notification clearly helps, such as \"Tell me when my order ships\", and let them choose what they receive in settings."
      },
      { id: "h-perf", type: "heading", level: 2, text: "Performance and offline states" },
      {
        id: "perf1",
        type: "paragraph",
        text: "Crashes and freezes are the fastest way to a one-star review. Google Play tracks them in Android vitals, and apps above the bad-behaviour thresholds, a user-perceived crash rate of 1.09% or an ANR (app not responding) rate of 0.47%, can be shown less in the store."
      },
      {
        id: "perf2",
        type: "list",
        style: "bullet",
        items: [
          "**Show something immediately.** A skeleton screen beats a spinner, and cached content beats both.",
          "**Plan for bad networks.** Say clearly when the app is offline, keep what the user typed, and retry on its own.",
          "**Make actions feel instant** by updating the screen first and syncing in the background, with a clear message if it fails.",
          "**Watch app size and battery.** Heavy downloads and background work cost installs and reviews."
        ]
      },
      { id: "h-a11y", type: "heading", level: 2, text: "Accessibility on mobile" },
      {
        id: "a11y1",
        type: "paragraph",
        text: "Many people use larger text, screen readers or voice control on their phones. Testing with these is quick and catches problems that affect everyone."
      },
      {
        id: "a11y2",
        type: "list",
        style: "bullet",
        items: [
          "**Turn on the largest text size** (Dynamic Type on iOS, font size on Android) and check that nothing is cut off.",
          "**Try the main task with VoiceOver and TalkBack.** Every button needs a name that makes sense when read aloud.",
          "**Check contrast** in light and dark mode, and do not rely on colour alone to show status.",
          "**Respect reduced motion** and avoid flashing animations."
        ]
      },
      { id: "h-ai", type: "heading", level: 2, text: "AI features need clear edges" },
      {
        id: "ai1",
        type: "paragraph",
        text: "Many apps now include an AI assistant or smart suggestions. They are only useful when people trust them: show what the AI used to reach an answer, make it easy to edit or undo, and never let it take an action that costs money or sends a message without the user confirming."
      },
      { id: "h-test", type: "heading", level: 2, text: "Test before the store does it for you" },
      {
        id: "test1",
        type: "paragraph",
        text: "Store reviews are usability tests you cannot control. Run your own first. TestFlight on iOS and internal or closed testing tracks on Google Play make it easy to put a build in real hands before launch."
      },
      {
        id: "test2",
        type: "list",
        style: "number",
        items: [
          "Write three tasks a new user must be able to finish.",
          "Watch five people try them on their own phones, without helping.",
          "Fix what more than one person struggled with, then test again.",
          "After launch, track task completion, crash rate, retention and review themes every release."
        ]
      },
      { id: "h-check", type: "heading", level: 2, text: "The short checklist" },
      {
        id: "checklist",
        type: "list",
        style: "bullet",
        items: [
          "A new user finishes one real task in the first minute.",
          "Permissions are asked in context, with a reason.",
          "Main actions are in thumb reach, with 44 pt / 48 dp targets.",
          "Navigation, back and controls follow iOS and Android conventions.",
          "Passkeys or Sign in with Apple and Google are offered.",
          "Notifications are asked for after a clear benefit.",
          "Crash and ANR rates are below Android vitals thresholds.",
          "The app works with large text, VoiceOver and TalkBack.",
          "Five people have tried the main tasks before release."
        ]
      },
      {
        id: "faq1",
        type: "faq",
        question: "What is mobile app usability?",
        answer: "Mobile app usability is how easily people can learn an app and complete their tasks on a phone, usually one-handed and on the move, without errors or frustration. It covers onboarding, navigation, tap targets, speed, sign-in and accessibility."
      },
      {
        id: "faq2",
        type: "faq",
        question: "How big should buttons be in a mobile app?",
        answer: "Apple recommends tap targets of at least 44 by 44 points and Material Design at least 48 by 48 dp. WCAG 2.2 sets a minimum of 24 by 24 CSS pixels or enough spacing around smaller targets."
      },
      {
        id: "faq3",
        type: "faq",
        question: "Should an app ask for notification permission on first launch?",
        answer: "Usually not. Ask after the user does something where a notification clearly helps them, explain what they will receive, and let them change it in settings. People who understand the benefit are more likely to say yes."
      },
      {
        id: "faq4",
        type: "faq",
        question: "Should we design the same app for iOS and Android?",
        answer: "Share the brand, content and flows, but follow each platform's conventions for navigation, back behaviour, controls and system settings. Users expect an app to behave like the rest of their phone."
      },
      { id: "srcrule", type: "divider" },
      {
        id: "sources",
        type: "paragraph",
        text: "**Sources:** [Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/) (Apple); [Material Design 3](https://m3.material.io/) (Google); [Android vitals](https://developer.android.com/topic/performance/vitals) and [Notification runtime permission](https://developer.android.com/develop/ui/views/notifications/notification-permission) (Android Developers); [Passkeys](https://developers.google.com/identity/passkeys) (Google); [Web Content Accessibility Guidelines 2.2](https://www.w3.org/TR/WCAG22/) (W3C); [Why you only need to test with 5 users](https://www.nngroup.com/articles/why-you-only-need-to-test-with-5-users/) (Nielsen Norman Group)."
      }
    ]
  }
];
