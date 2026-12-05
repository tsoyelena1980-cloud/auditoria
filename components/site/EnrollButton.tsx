"use client";

export function EnrollButton({
  courseId,
  cohortId,
  source = "assistant_button",
  className = "btn",
  children,
}: {
  courseId?: string;
  cohortId?: string;
  source?: "assistant_button" | "course_page" | "assistant_auto";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        window.dispatchEvent(new CustomEvent("assistant:open", { detail: { courseId, cohortId, source } }));
      }}
    >
      {children}
    </button>
  );
}
