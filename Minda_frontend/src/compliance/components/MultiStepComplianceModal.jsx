import { useState } from "react";
import {
  X,
  CheckCircle2,
  Circle,
  ChevronRight,
  ChevronLeft,
  Loader2,
  FileCheck2,
  AlertCircle,
  Clock,
  ListChecks,
} from "lucide-react";
import DynamicComplianceForm from "./DynamicComplianceForm";
import { useComplianceRegister } from "../hooks/useComplianceRegister";
import { useComplianceFormConfig } from "../hooks/useComplianceFormConfig";
import StatusBadge from "./StatusBadge";
import { formatDate } from "../constants";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2";

const RingProgress = ({ value = 0, size = 58, stroke = 6, children }) => {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const normalizedValue = Math.min(100, Math.max(0, value));
  const offset =
    circumference - (normalizedValue / 100) * circumference;

  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${normalizedValue}% complete`}
    >
      <svg
        aria-hidden="true"
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          className="text-slate-100"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          className={
            normalizedValue === 100
              ? "text-emerald-600"
              : "text-blue-700"
          }
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{
            transition: "stroke-dashoffset 700ms ease-out",
          }}
        />
      </svg>

      <div className="absolute inset-0 flex items-center justify-center">
        {children}
      </div>
    </div>
  );
};

const MultiStepComplianceModal = ({
  open,
  onClose,
  plantId,
  items = [],
  groupName,
  groupCode,
  isPlantHead = false,
}) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [completed, setCompleted] = useState({});
  const [viewMode, setViewMode] = useState(false);
  const [prevOpen, setPrevOpen] = useState(false);

  // Preserve the original render-phase wizard reset behavior.
  if (open && !prevOpen) {
    setPrevOpen(true);
    setStepIndex(0);
    setViewMode(false);

    const prefilled = {};
    items.forEach((item) => {
      if (item.filled) prefilled[item.template_id] = true;
    });
    setCompleted(prefilled);
  } else if (!open && prevOpen) {
    setPrevOpen(false);
  }

  if (!open) return null;

  const totalSteps = items.length;
  const completedCount = Object.keys(completed).length;
  const progressPct =
    totalSteps > 0
      ? Math.round((completedCount / totalSteps) * 100)
      : 0;
  const allDone =
    totalSteps > 0 && completedCount === totalSteps;

  const currentItem = items[stepIndex] || null;
  const isLastStep = stepIndex === totalSteps - 1;

  const handleSaved = (templateId) => {
    setCompleted((previous) => ({
      ...previous,
      [templateId]: true,
    }));

    if (!isLastStep) {
      setTimeout(
        () => setStepIndex((current) => current + 1),
        400,
      );
    }
  };

  const selectStep = (index) => {
    setStepIndex(index);
    setViewMode(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 p-0 backdrop-blur-sm sm:items-center sm:p-5">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="compliance-modal-title"
        aria-describedby="compliance-modal-description"
        className="flex max-h-[96dvh] w-full max-w-5xl animate-[modalEnter_240ms_ease-out] flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:max-h-[92vh] sm:rounded-3xl"
      >
        {/* Solid progress indicator provides status without visual noise. */}
        <div
          className="h-1 shrink-0 bg-slate-100"
          role="progressbar"
          aria-label="Overall completion"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progressPct}
        >
          <div
            className={`h-full transition-all duration-700 ${
              allDone ? "bg-emerald-600" : "bg-blue-700"
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <header className="relative shrink-0 border-b border-slate-200 bg-white px-5 py-5 sm:px-7 sm:py-6">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close compliance form"
            className={`${focusRing} absolute right-4 top-4 inline-flex size-10 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-950 sm:right-6 sm:top-6`}
          >
            <X aria-hidden="true" size={19} />
          </button>

          <div className="flex items-center gap-4 pr-12">
            <div className="hidden size-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 ring-1 ring-blue-100 xs:flex sm:flex">
              <FileCheck2 aria-hidden="true" size={21} />
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase tracking-widest text-blue-700">
                {groupCode
                  ? `Form ${groupCode}`
                  : "Compliance form"}
              </p>
              <h2
                id="compliance-modal-title"
                className="mt-1 truncate text-lg font-bold tracking-tight text-slate-950 sm:text-xl"
              >
                {groupName}
              </h2>
              <p
                id="compliance-modal-description"
                className="mt-1 flex items-center gap-1.5 text-sm text-slate-500"
              >
                <ListChecks
                  aria-hidden="true"
                  size={14}
                  className="shrink-0"
                />
                <span>
                  <strong className="font-semibold text-slate-800">
                    {completedCount}
                  </strong>{" "}
                  of {totalSteps} filled
                </span>
              </p>
            </div>

            <RingProgress value={progressPct}>
              {allDone ? (
                <CheckCircle2
                  aria-hidden="true"
                  size={22}
                  className="text-emerald-600"
                />
              ) : (
                <span className="text-xs font-bold tabular-nums text-slate-800">
                  {progressPct}%
                </span>
              )}
            </RingProgress>
          </div>
        </header>

        {/* Horizontal navigator remains available on every viewport. */}
        <nav
          aria-label="Compliance form steps"
          className="scrollbar-thin shrink-0 overflow-x-auto border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-6"
        >
          <ol className="flex min-w-max gap-2">
            {items.map((item, index) => {
              const done = !!completed[item.template_id];
              const active = index === stepIndex;

              return (
                <li key={item.template_id}>
                  <button
                    type="button"
                    onClick={() => selectStep(index)}
                    aria-current={active ? "step" : undefined}
                    aria-label={`${item.compliance_name}${
                      done ? ", completed" : ""
                    }`}
                    className={`${focusRing} inline-flex min-h-9 items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      active
                        ? "border-blue-700 bg-blue-700 text-white shadow-sm"
                        : done
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          : "border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-800"
                    }`}
                  >
                    {done ? (
                      <CheckCircle2
                        aria-hidden="true"
                        size={14}
                      />
                    ) : (
                      <Circle aria-hidden="true" size={14} />
                    )}
                    {`Form ${item.form_code || `${groupCode || ""}${index + 1}`}`}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* Desktop sidebar improves orientation in longer workflows. */}
          <aside className="scrollbar-thin hidden w-64 shrink-0 overflow-y-auto border-r border-slate-200 bg-slate-50 md:flex md:flex-col">
            <div className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 px-4 py-4">
              <div className="mb-2 flex items-center justify-between gap-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Sub-compliances
                </p>
                <span className="text-xs font-bold tabular-nums text-slate-700">
                  {completedCount}/{totalSteps}
                </span>
              </div>

              <div className="h-1.5 overflow-hidden rounded-full bg-slate-200">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${
                    allDone ? "bg-emerald-600" : "bg-blue-700"
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            <nav
              aria-label="Detailed compliance steps"
              className="p-2"
            >
              <ol className="flex flex-col gap-1">
                {items.map((item, index) => {
                  const done = !!completed[item.template_id];
                  const active = index === stepIndex;

                  return (
                    <li key={item.template_id}>
                      <button
                        type="button"
                        onClick={() => selectStep(index)}
                        aria-current={active ? "step" : undefined}
                        className={`${focusRing} relative w-full rounded-xl px-3 py-3 text-left transition ${
                          active
                            ? "bg-white shadow-sm ring-1 ring-slate-200"
                            : "hover:bg-white"
                        }`}
                      >
                        {active && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-y-3 left-0 w-1 rounded-r-full bg-blue-700"
                          />
                        )}

                        <div className="flex items-start gap-2.5">
                          <span
                            className={`mt-0.5 shrink-0 ${
                              done
                                ? "text-emerald-600"
                                : active
                                  ? "text-blue-700"
                                  : "text-slate-300"
                            }`}
                          >
                            {done ? (
                              <CheckCircle2
                                aria-hidden="true"
                                size={17}
                              />
                            ) : (
                              <Circle
                                aria-hidden="true"
                                size={17}
                              />
                            )}
                          </span>

                          <span className="min-w-0">
                            <span
                              className={`block truncate text-xs font-semibold leading-5 ${
                                active
                                  ? "text-slate-950"
                                  : "text-slate-700"
                              }`}
                            >
                              {item.compliance_name}
                            </span>

                            {item.frequency && (
                              <span className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                                <Clock
                                  aria-hidden="true"
                                  size={11}
                                />
                                {item.frequency}
                              </span>
                            )}
                          </span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </nav>
          </aside>

          <div className="scrollbar-thin min-w-0 flex-1 overflow-y-auto bg-white">
            {currentItem && (
              <StepForm
                key={`${currentItem.template_id}-${stepIndex}`}
                plantId={plantId}
                item={currentItem}
                isPlantHead={isPlantHead}
                stepLabel={`Form ${currentItem.form_code || `${groupCode || ""}${stepIndex + 1}`}`}
                stepIndex={stepIndex}
                totalSteps={totalSteps}
                alreadyDone={!!completed[currentItem.template_id]}
                onSaved={() =>
                  handleSaved(currentItem.template_id)
                }
                onPrev={
                  stepIndex > 0
                    ? () =>
                        setStepIndex(
                          (current) => current - 1,
                        )
                    : null
                }
                onNext={
                  !isLastStep
                    ? () =>
                        setStepIndex(
                          (current) => current + 1,
                        )
                    : null
                }
                onClose={onClose}
                isLast={isLastStep}
                completedCount={completedCount}
                totalCount={totalSteps}
              />
            )}
          </div>
        </div>
      </section>

      <style>{`
        @keyframes modalEnter {
          from {
            opacity: 0;
            transform: translateY(12px) scale(0.985);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }

        @keyframes noticeEnter {
          from {
            opacity: 0;
            transform: translateY(-4px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        .animate-notice {
          animation: noticeEnter 200ms ease-out;
        }

        .scrollbar-thin {
          scrollbar-width: thin;
          scrollbar-color: #cbd5e1 transparent;
        }

        .scrollbar-thin::-webkit-scrollbar {
          width: 6px;
          height: 6px;
        }

        .scrollbar-thin::-webkit-scrollbar-thumb {
          border-radius: 9999px;
          background: #cbd5e1;
        }

        .scrollbar-thin::-webkit-scrollbar-track {
          background: transparent;
        }

        @media (prefers-reduced-motion: reduce) {
          .animate-notice,
          [class*="animate-[modalEnter"] {
            animation: none;
          }
        }
      `}</style>
    </div>
  );
};

const StepForm = ({
  plantId,
  item,
  isPlantHead,
  stepLabel,
  stepIndex,
  totalSteps,
  alreadyDone,
  onSaved,
  onPrev,
  onNext,
  onClose,
  isLast,
  completedCount,
  totalCount,
}) => {
  const isEdit = !!item.record;
  const effectiveTemplateId = item.template_id;

  const { create, update } = useComplianceRegister(
    {},
    { enableList: false, enableStats: false },
  );

  const { data: config, isLoading } =
    useComplianceFormConfig(
      {
        plant_id: plantId,
        template_id: effectiveTemplateId,
        category_id: item.record?.category_id,
      },
      !!plantId,
    );

  const [saved, setSaved] = useState(false);

  const handleSubmit = (formData) => {
    const done = () => {
      setSaved(true);
      onSaved();
    };

    if (isEdit) {
      update.mutate(
        { id: item.record._id, formData },
        { onSuccess: done },
      );
    } else {
      create.mutate(formData, { onSuccess: done });
    }
  };

  const fields = config?.fields ?? [];
  const categories = config?.categories ?? [];
  const initialValues = isEdit
    ? item.record
    : config?.prefill || {};

  return (
    <div className="flex flex-col gap-6 p-5 sm:p-7 lg:p-8">
      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-blue-50 px-2 py-1 text-xs font-bold uppercase tracking-wider text-blue-700">
              {stepLabel}
            </span>

            <span className="text-xs font-semibold tabular-nums text-slate-500">
              {stepIndex + 1} of {totalSteps}
            </span>

            {alreadyDone && (
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2
                  aria-hidden="true"
                  size={12}
                />
                Filled
              </span>
            )}
          </div>

          <h3 className="text-balance text-lg font-bold leading-snug tracking-tight text-slate-950">
            {item.compliance_name}
          </h3>

          {item.frequency && (
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
              <Clock aria-hidden="true" size={12} />
              {item.frequency}
            </p>
          )}
        </div>

        <div className="shrink-0">
          <StatusBadge status={item.status} />
        </div>
      </header>

      {item.filled && item.expiry_date && (
        <div className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm">
          <AlertCircle
            aria-hidden="true"
            size={17}
            className="mt-0.5 shrink-0 text-blue-700"
          />
          <p className="leading-6 text-slate-600">
            Last filled · expires{" "}
            <strong className="font-semibold text-slate-900">
              {formatDate(item.expiry_date)}
            </strong>
          </p>
        </div>
      )}

      {saved && (
        <div
          role="status"
          aria-live="polite"
          className="animate-notice flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700"
        >
          <CheckCircle2
            aria-hidden="true"
            size={17}
            className="shrink-0"
          />
          Compliance saved successfully
        </div>
      )}

      {isLoading ? (
        <div
          role="status"
          className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 text-sm text-slate-500"
        >
          <Loader2
            aria-hidden="true"
            size={23}
            className="animate-spin text-blue-700"
          />
          Loading form…
        </div>
      ) : fields.length === 0 ? (
        <div className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-6 text-center">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-white text-slate-400 shadow-sm ring-1 ring-slate-200">
            <FileCheck2 aria-hidden="true" size={23} />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-700">
              No fields configured
            </p>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              This compliance form does not have any fields yet.
            </p>
          </div>
        </div>
      ) : (
        <DynamicComplianceForm
          key={`${item.record?._id || effectiveTemplateId}-${plantId}`}
          fields={fields}
          categories={categories}
          initialValues={initialValues}
          existingRecord={isEdit ? item.record : null}
          isPlantHead={isPlantHead}
          hiddenValues={{
            plant_id: plantId,
            template_id: effectiveTemplateId,
          }}
          submitting={create.isPending || update.isPending}
          submitLabel={
            isEdit ? "Update & Continue" : "Save & Continue"
          }
          onSubmit={handleSubmit}
        />
      )}

      <footer className="flex items-center justify-between gap-3 border-t border-slate-200 pt-5">
        <button
          type="button"
          onClick={onPrev}
          disabled={!onPrev}
          className={`${focusRing} inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-40`}
        >
          <ChevronLeft aria-hidden="true" size={17} />
          Previous
        </button>

        {isLast ? (
          <button
            type="button"
            onClick={onClose}
            className={`${focusRing} inline-flex min-h-11 items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition ${
              completedCount === totalCount
                ? "bg-emerald-600 text-white shadow-md shadow-emerald-950/10 hover:bg-emerald-700"
                : "border border-slate-200 bg-white text-slate-700 shadow-sm hover:bg-slate-50"
            }`}
          >
            <CheckCircle2 aria-hidden="true" size={17} />
            {completedCount === totalCount
              ? "All done — close"
              : "Close"}
          </button>
        ) : (
          <button
            type="button"
            onClick={onNext}
            className={`${focusRing} inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50`}
          >
            Skip
            <ChevronRight aria-hidden="true" size={17} />
          </button>
        )}
      </footer>
    </div>
  );
};

export default MultiStepComplianceModal;