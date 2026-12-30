import { notFound } from "next/navigation";
import { can } from "@/lib/access";
import { requireArea } from "@/lib/auth";
import { applicationCounts, getJobById } from "@/lib/careers";
import { JobEditor, type EditorJob } from "@/components/careers/JobEditor";

export const dynamic = "force-dynamic";

/** ISO time → YYYY-MM-DD in Pakistan time, for the date input. */
function dateInput(iso: string | null) {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(new Date(iso));
}

export default async function EditJobPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireArea("careers", "edit");
  const { id } = await params;

  let initial: EditorJob;
  let applicants = 0;
  if (id === "new") {
    initial = {
      id: "",
      title: "",
      slug: "",
      department: "",
      location: "Islamabad, Pakistan",
      workMode: "onsite",
      employmentType: "full_time",
      experience: "",
      salaryMin: "",
      salaryMax: "",
      salaryCurrency: "PKR",
      salaryPeriod: "month",
      showSalary: true,
      summary: "",
      coverUrl: "",
      blocks: [{ id: "intro", type: "paragraph", text: "" }],
      status: "draft",
      featured: false,
      closesAt: ""
    };
  } else {
    const job = await getJobById(id);
    if (!job) notFound();
    applicants = (await applicationCounts()).byJob[job.id] || 0;
    initial = {
      id: job.id,
      title: job.title,
      slug: job.slug,
      department: job.department,
      location: job.location,
      workMode: job.workMode,
      employmentType: job.employmentType,
      experience: job.experience,
      salaryMin: job.salaryMin ? String(job.salaryMin) : "",
      salaryMax: job.salaryMax ? String(job.salaryMax) : "",
      salaryCurrency: job.salaryCurrency,
      salaryPeriod: job.salaryPeriod,
      showSalary: job.showSalary,
      summary: job.summary,
      coverUrl: job.coverUrl,
      blocks: job.blocks.length ? job.blocks : [{ id: "intro", type: "paragraph", text: "" }],
      status: job.status,
      featured: job.featured,
      closesAt: dateInput(job.closesAt)
    };
  }

  return <JobEditor initial={initial} applicants={applicants} seesApplicants={can(user, "applicants", "view")} />;
}
