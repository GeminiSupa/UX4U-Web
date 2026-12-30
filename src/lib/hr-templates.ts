import type { ApplicationStatus } from "./careers-shared";
import { COMPANY_NAME, SITE_URL } from "./site";

export type HrTemplate = {
  label: string;
  subject: string;
  body: string;
  /** The stage this email is suggested for. */
  stage?: ApplicationStatus;
  /** The stage the applicant knows about once this has been sent. */
  tells?: ApplicationStatus;
};
export type InterviewPlan = { interviewAt?: string | null; interviewWhere?: string; interviewerName?: string };
type Applicant = { name: string; jobTitle: string };
type Role = { employment: string; mode: string; location: string } | null;

const GENERAL = "General application";

/** Every email HR sends an applicant. `stage` marks the one that fits when an applicant is moved there. */
export function hrTemplates(applicant: Applicant, role: Role = null, plan: InterviewPlan = {}): HrTemplate[] {
  const at = plan.interviewAt ? new Date(plan.interviewAt) : null;
  const inPakistan = { timeZone: "Asia/Karachi" } as const;
  const date = at ? at.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", ...inPakistan }) : "[Add date]";
  const time = at ? at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", ...inPakistan }) : "[Add time]";
  const where = plan.interviewWhere?.replace(/\s+/g, " ").trim() || "[Add meeting link or address]";
  const meets = plan.interviewerName || "[Add interviewer name]";
  const general = !applicant.jobTitle || applicant.jobTitle === GENERAL;
  const hi = `Dear ${applicant.name.trim().split(/\s+/)[0]},`;
  const forRole = general ? `a role at ${COMPANY_NAME}` : `the ${applicant.jobTitle} role at ${COMPANY_NAME}`;
  const title = general ? COMPANY_NAME : `${applicant.jobTitle} at ${COMPANY_NAME}`;
  const position = general ? "[Add position]" : applicant.jobTitle;
  const make = (label: string, subject: string, parts: string[], stage?: ApplicationStatus, tells = stage): HrTemplate => ({
    label,
    subject,
    body: [hi, ...parts].join("\n\n"),
    stage,
    tells
  });

  return [
    make("Application received", `We received your application: ${title}`, [
      `Thank you for applying for ${forRole}. Your CV has reached us, and a real person will read it.`,
      "If your experience fits what we need, we will contact you by email or WhatsApp to arrange a short call. Because we read every application, this can take up to two weeks.",
      `You can see our other open roles at ${SITE_URL}/careers`
    ], "new"),
    make("Under review", `Your application is under review: ${title}`, [
      `Thank you for your patience. Your application for ${forRole} is now being reviewed by our team.`,
      "We are looking at your experience and past work against what the role needs. You do not need to do anything for now. We will write to you with a decision either way.",
      "If something has changed since you applied, such as your notice period or availability, simply reply to this email."
    ], "reviewing"),
    make("Shortlisted: short call", `You have been shortlisted: ${title}`, [
      `Good news: you have been shortlisted for ${forRole}.`,
      "The next step is a 20-minute call. We would like to hear about you, tell you more about the role, and answer your questions.",
      "Please reply with:",
      "- Two or three times that suit you this week\n- The best phone number to reach you on\n- Your current notice period",
      "We look forward to speaking with you."
    ], "shortlisted"),
    make("Interview invitation", `Interview invitation: ${title}`, [
      `We enjoyed learning about your background and would like to invite you to an interview for ${forRole}.`,
      `Date: ${date}\nTime: ${time} (Pakistan time)\nDuration: 45 minutes\nWhere: ${where}\nYou will meet: ${meets}`,
      "Please have one or two projects ready that you are proud of, and be prepared to explain what you did and why.",
      "Reply to confirm that the time works for you. If it does not, send us two others and we will do our best to move it."
    ], "interview"),
    make("Interview reminder", `Reminder: your interview with ${COMPANY_NAME}`, [
      `This is a short reminder of your interview for ${forRole}.`,
      `Date: ${date}\nTime: ${time} (Pakistan time)\nWhere: ${where}`,
      "If anything has come up, reply to this email and we will find another time."
    ], undefined, "interview"),
    make("Interview rescheduled", `New time for your interview with ${COMPANY_NAME}`, [
      `We need to move your interview for ${forRole}, and we are sorry for the change. The new details are:`,
      `Date: ${date}\nTime: ${time} (Pakistan time)\nWhere: ${where}`,
      "Please reply to confirm. If this does not suit you, send us two times that do."
    ], undefined, "interview"),
    make("Practical task", `Next step, practical task: ${title}`, [
      `Thank you for speaking with us. The next step for ${forRole} is a small practical task, so we can see how you work.`,
      "Task: [Add task or link]\nDeadline: [Add deadline]\nExpected time: [Add hours]\nPayment: [Add amount]",
      "There are no trick questions. Tell us what you chose to do, what you left out and why. If anything is unclear, please ask."
    ]),
    make("Request more details", `A few more details for your application: ${title}`, [
      `We are reviewing your application for ${forRole} and need a little more information before we can continue.`,
      "Please send us:",
      "- [Add what you need]",
      "You can reply directly to this email."
    ]),
    make("Job offer", `Your job offer from ${COMPANY_NAME}`, [
      "Congratulations! We were impressed by your interview and your work, and we are pleased to offer you a position on our team.",
      [
        `Position: ${position}`,
        `Employment: ${role?.employment || "[Add employment type]"}`,
        `Location: ${role ? [role.mode, role.location].filter(Boolean).join(", ") : "[Add location]"}`,
        "Salary: [Add salary]",
        "Start date: [Add start date]",
        "Reply by: [Add reply date]"
      ].join("\n"),
      "This email is a summary. The written offer with the full terms will follow for you to read and sign.",
      "To accept, reply to this email by the date above. If you would like to talk anything through first, we are happy to arrange a call."
    ], "offer"),
    make("Welcome and onboarding", `Welcome to ${COMPANY_NAME}`, [
      `Welcome to the team! We are very happy that you are joining ${COMPANY_NAME}.`,
      `Position: ${position}\nFirst day: [Add start date]\nStart time: [Add time]\nWhere: [Add office address or meeting link]\nYour contact: [Add name]`,
      "Please have these ready on your first day:",
      "- Your original CNIC\n- Your educational certificates\n- An experience letter from your last employer, if you have one\n- Your bank account details for salary",
      "For your security, please do not send these documents by email. We will collect them in person or tell you how to share them safely.",
      "If you have any questions before you start, just reply to this email."
    ], "hired"),
    make("Not moving forward", `Update on your application: ${title}`, [
      `Thank you for applying for ${forRole} and for the time you put into it.`,
      "After careful review, we have decided to move forward with other candidates whose experience is closer to what this role needs right now.",
      `We will keep your CV for up to 12 months, as you agreed when you applied, and may contact you if a suitable role opens. You can also follow our open roles at ${SITE_URL}/careers`,
      "We wish you every success in your search."
    ], "rejected"),
    make("Polite decline (short)", `Thank you for applying: ${title}`, [
      `Thank you for your interest in ${forRole}.`,
      "We read your application with care. It is not the right match for us at the moment, so we will not be taking it further this time.",
      "We appreciate the effort you put in and wish you all the best."
    ], undefined, "rejected"),
    make("After interview: not selected", `Following your interview with ${COMPANY_NAME}`, [
      `Thank you for taking the time to interview for ${forRole}. We enjoyed our conversation.`,
      "After careful consideration, we have decided to offer the role to another candidate. This was not an easy decision.",
      "We would be glad to hear from you again for future roles, and we wish you every success."
    ], undefined, "rejected"),
    make("Role on hold", `Update on the role: ${title}`, [
      `We are writing to let you know that hiring for ${forRole} is on hold for now. This is not a reflection on your application.`,
      "We will contact you if hiring starts again. If your plans change in the meantime, or you accept another offer, please let us know."
    ]),
    make("No reply yet: follow-up", `Are you still interested? ${title}`, [
      `We wrote to you recently about your application for ${forRole} and have not heard back.`,
      "If you are still interested, please reply by [Add date] and we will continue. If you have decided on something else, that is completely fine. A short note helps us plan."
    ]),
    make("Blank", `Your application to ${COMPANY_NAME}`, ["[Add your message]"])
  ];
}
