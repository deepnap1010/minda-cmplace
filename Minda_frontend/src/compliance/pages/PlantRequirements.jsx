import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import factory from "../../../public/factory.png";
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Layers,
  Loader2,
  Plus,
  Save,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { usePlantsSummary } from "../hooks/usePlantCompliance";
import { useComplianceCatalog } from "../hooks/useComplianceCatalog";
import { usePlantRequirements } from "../hooks/usePlantRequirements";
import ComplianceFormBuilder from "../components/ComplianceFormBuilder";
import complianceApi from "../api";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2";

/* Premium responsive plant requirements overview. */
const PlantRequirements = () => {
  const plantsQuery = usePlantsSummary();
  const { categoriesQuery } = useComplianceCatalog();
  const templatesQuery = useQuery({
    queryKey: ["compliance-all-templates"],
    queryFn: () => complianceApi.allTemplates(),
  });

  const plants = plantsQuery.data ?? [];
  const categories = categoriesQuery.data ?? [];
  const templates = templatesQuery.data ?? [];

  const [editing, setEditing] = useState(null);
  const [builderOpen, setBuilderOpen] = useState(false);

  return (
    <main className="min-h-screen bg-slate-50">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
        <header className="mb-8 flex flex-col gap-5 border-b border-slate-200 pb-7 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-start gap-4">
            <Link
              to="/compliance"
              aria-label="Back to compliance"
              className={`${focusRing} mt-0.5 inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:border-slate-300 hover:text-slate-950`}
            >
              <ArrowLeft aria-hidden="true" size={18} />
            </Link>

            <div>
              <p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-blue-700">
                <SlidersHorizontal aria-hidden="true" size={14} />
                Compliance setup
              </p>
              <h1 className="text-balance text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
                Plant requirements
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                Assign and manage the compliance sub-categories each plant must
                maintain.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setBuilderOpen(true)}
            className={`${focusRing} inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-950/10 transition hover:bg-blue-800 active:translate-y-px sm:self-auto`}
          >
            <Plus aria-hidden="true" size={18} />
            New compliance
          </button>
        </header>

        {plantsQuery.isLoading ? (
          <div
            role="status"
            className="flex min-h-72 items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white text-sm text-slate-500 shadow-sm"
          >
            <Loader2
              aria-hidden="true"
              size={22}
              className="animate-spin text-blue-700"
            />
            Loading plants…
          </div>
        ) : plants.length === 0 ? (
          <section className="rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center shadow-sm">
            <div className="mx-auto flex size-14 items-center justify-center">
              <img
                src={factory}
                alt="Factory"
                className="w-10 h-10 object-contain drop-shadow-sm"
              />
            </div>
            <h2 className="mt-4 font-semibold text-slate-900">
              No plants found
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Add a plant under Plant management to begin assigning compliance.
            </p>
          </section>
        ) : (
          <section
            aria-label="Plants"
            className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3"
          >
            {plants.map((plant) => (
              <PlantCard
                key={plant.plant_id}
                plant={plant}
                onManage={() => setEditing(plant)}
              />
            ))}
          </section>
        )}

        {editing && (
          <RequirementsEditor
            plant={editing}
            categories={categories}
            templates={templates}
            onClose={() => setEditing(null)}
          />
        )}

        <ComplianceFormBuilder
          open={builderOpen}
          onClose={() => setBuilderOpen(false)}
        />
      </div>

      <style>{`
        .scrollbar-thin {
          scrollbar-width: thin;
          scrollbar-color: #cbd5e1 transparent;
        }

        .scrollbar-thin::-webkit-scrollbar {
          width: 6px;
          height: 6px;
        }

        .scrollbar-thin::-webkit-scrollbar-thumb {
          background: #cbd5e1;
          border-radius: 9999px;
        }

        .scrollbar-thin::-webkit-scrollbar-track {
          background: transparent;
        }
      `}</style>
    </main>
  );
};

const FORM_DOT = (item) => {
  if (!item.filled) return "bg-slate-300";
  if (item.status === "Overdue") return "bg-red-500";
  if (item.status === "Due Soon") return "bg-amber-500";
  return "bg-emerald-600";
};

const PlantCard = ({ plant: p, onManage }) => (
  <article className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-xl hover:shadow-slate-950/5">
    <div className="flex flex-1 flex-col p-5 sm:p-6">
      <div className="flex min-w-0 items-start gap-4">
        <div className="flex size-12 shrink-0 items-center justify-center">
          <img
            src={factory}
            alt="Factory"
            className="w-10 h-10 object-contain drop-shadow-sm"
          />
        </div>

        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold text-slate-950">
            {p.plant_name}
          </h2>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            {p.categoryCount} categor
            {p.categoryCount === 1 ? "y" : "ies"}
            <span aria-hidden="true"> · </span>
            {p.subCategoryCount} sub-categor
            {p.subCategoryCount === 1 ? "y" : "ies"}
          </p>
        </div>
      </div>

      {/* Status badges improve scanning and retain accessible text labels. */}
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
          <CheckCircle2 aria-hidden="true" size={14} />
          {p.filled} filled
        </span>

        {p.overdue > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700">
            <AlertTriangle aria-hidden="true" size={14} />
            {p.overdue} overdue
          </span>
        )}

        {p.pending > 0 && (
          <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
            {p.pending} pending
          </span>
        )}
      </div>

      <div className="mt-6 flex flex-1 flex-col border-t border-slate-100 pt-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Assigned forms
          </h3>
          {p.subCategoryCount > 0 && (
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-600">
              {p.subCategoryCount}
            </span>
          )}
        </div>

        {p.assignedGroups?.length ? (
          <div className="scrollbar-thin max-h-48 overflow-y-auto pr-2">
            <div className="flex flex-col gap-4">
              {p.assignedGroups.map((group) => (
                <div key={group.code}>
                  <div className="mb-2 flex min-w-0 items-center gap-2">
                    <span className="shrink-0 rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700">
                      {group.code}
                    </span>
                    <span className="truncate text-xs font-medium text-slate-500">
                      {group.name}
                    </span>
                  </div>

                  <div className="flex flex-col gap-2">
                    {group.items.map((item) => (
                      <div
                        key={item.label}
                        title={item.name}
                        className="flex min-w-0 items-center gap-2.5 text-xs"
                      >
                        <span
                          aria-hidden="true"
                          className={`size-2 shrink-0 rounded-full ${FORM_DOT(item)}`}
                        />
                        <span className="w-8 shrink-0 font-bold tabular-nums text-blue-700">
                          {item.label}
                        </span>
                        <span className="truncate text-slate-600">
                          {item.name}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex min-h-20 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 text-center">
            <span className="text-xs text-slate-500">
              No compliance assigned yet
            </span>
          </div>
        )}
      </div>
    </div>

    <footer className="flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50 px-5 py-4 sm:px-6">
      <Link
        to={`/compliance/plant/${p.plant_id}`}
        className={`${focusRing} inline-flex min-h-10 items-center gap-1 rounded-lg px-1 text-xs font-semibold text-slate-600 transition hover:text-blue-700`}
      >
        View compliance
        <ChevronRight aria-hidden="true" size={14} />
      </Link>

      <button
        type="button"
        onClick={onManage}
        className={`${focusRing} inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 active:translate-y-px`}
      >
        <SlidersHorizontal aria-hidden="true" size={15} />
        Manage
      </button>
    </footer>
  </article>
);

const RequirementsEditor = ({ plant, categories, templates, onClose }) => {
  const { requirementsQuery, save } = usePlantRequirements(plant.plant_id);

  const byCat = useMemo(() => {
    const grouped = {};

    for (const template of templates) {
      (grouped[template.category_id] ||= []).push(template);
    }

    return grouped;
  }, [templates]);

  const [selected, setSelected] = useState(new Set());
  const [expanded, setExpanded] = useState(new Set());
  const [syncKey, setSyncKey] = useState(null);

  const ready = !!requirementsQuery.data && templates.length > 0;

  // Preserve the original render-phase synchronization behavior.
  if (ready && requirementsQuery.dataUpdatedAt !== syncKey) {
    setSyncKey(requirementsQuery.dataUpdatedAt);

    const nextSelected = new Set();

    for (const requirement of requirementsQuery.data) {
      if (requirement.template_id) {
        nextSelected.add(requirement.template_id);
      } else if (requirement.category_id) {
        (byCat[requirement.category_id] || []).forEach((template) =>
          nextSelected.add(template._id),
        );
      }
    }

    setSelected(nextSelected);
  }

  const toggleTemplate = (id) =>
    setSelected((previous) => {
      const next = new Set(previous);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const toggleCategory = (categoryId) =>
    setSelected((previous) => {
      const next = new Set(previous);
      const ids = (byCat[categoryId] || []).map((template) => template._id);
      const allSelected =
        ids.length > 0 && ids.every((id) => next.has(id));

      ids.forEach((id) =>
        allSelected ? next.delete(id) : next.add(id),
      );

      return next;
    });

  const toggleExpand = (categoryId) =>
    setExpanded((previous) => {
      const next = new Set(previous);
      next.has(categoryId)
        ? next.delete(categoryId)
        : next.add(categoryId);
      return next;
    });

  const handleSave = () =>
    save.mutate(
      { template_ids: [...selected] },
      { onSuccess: onClose },
    );

  const sortedCats = [...categories].sort((a, b) =>
    (a.code || "").localeCompare(b.code || ""),
  );

  return (
    <div
      role="presentation"
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="requirements-title"
        aria-describedby="requirements-description"
        className="flex h-full w-full max-w-xl animate-[reqSlide_.25s_ease-out] flex-col bg-white shadow-2xl"
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 px-5 py-5 sm:px-7">
          <div className="flex min-w-0 items-start gap-3.5">
            <div className="flex size-12 shrink-0 items-center justify-center">
              <img
                src={factory}
                alt="Factory"
                className="w-10 h-10 object-contain drop-shadow-sm"
              />
            </div>

            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-widest text-blue-700">
                Requirements
              </p>
              <h2
                id="requirements-title"
                className="mt-1 truncate text-lg font-bold tracking-tight text-slate-950"
              >
                {plant.plant_name}
              </h2>
              <p
                id="requirements-description"
                className="mt-1 text-xs leading-5 text-slate-500"
              >
                Select the sub-categories this plant must maintain.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close requirements"
            className={`${focusRing} inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900`}
          >
            <X aria-hidden="true" size={19} />
          </button>
        </header>

        <div className="scrollbar-thin flex-1 overflow-y-auto bg-slate-50 p-3 sm:p-5">
          {!ready ? (
            <div
              role="status"
              className="flex min-h-64 items-center justify-center gap-3 text-sm text-slate-500"
            >
              <Loader2
                aria-hidden="true"
                size={20}
                className="animate-spin text-blue-700"
              />
              Loading requirements…
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {sortedCats.map((category) => {
                const list = byCat[category._id] || [];
                const selectedCount = list.filter((template) =>
                  selected.has(template._id),
                ).length;
                const allSelected =
                  list.length > 0 && selectedCount === list.length;
                const someSelected =
                  selectedCount > 0 && !allSelected;
                const isOpen = expanded.has(category._id);
                const panelId = `category-${category._id}`;

                return (
                  <article
                    key={category._id}
                    className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                  >
                    <div
                      className={`flex items-center gap-3 px-4 py-3.5 ${selectedCount > 0 ? "bg-blue-50" : "bg-white"
                        }`}
                    >
                      <input
                        type="checkbox"
                        aria-label={`Select all requirements in ${category.name}`}
                        className={`${focusRing} size-4 shrink-0 cursor-pointer rounded border-slate-300 accent-blue-700`}
                        checked={allSelected}
                        ref={(element) => {
                          if (element) element.indeterminate = someSelected;
                        }}
                        onChange={() => toggleCategory(category._id)}
                      />

                      <button
                        type="button"
                        onClick={() => toggleExpand(category._id)}
                        aria-expanded={isOpen}
                        aria-controls={panelId}
                        className={`${focusRing} flex min-h-9 min-w-0 flex-1 items-center justify-between gap-3 rounded-lg text-left`}
                      >
                        <span className="truncate text-sm font-semibold text-slate-800">
                          {category.code && (
                            <span className="mr-1 text-slate-500">
                              {category.code}.
                            </span>
                          )}
                          {category.name}
                        </span>

                        <span className="flex shrink-0 items-center gap-2">
                          <span
                            className={`rounded-full px-2.5 py-1 text-[11px] font-bold tabular-nums ${selectedCount > 0
                              ? "bg-blue-100 text-blue-800"
                              : "bg-slate-100 text-slate-500"
                              }`}
                          >
                            {selectedCount}/{list.length}
                          </span>
                          <ChevronDown
                            aria-hidden="true"
                            size={17}
                            className={`text-slate-500 transition-transform duration-200 ${isOpen ? "rotate-180" : ""
                              }`}
                          />
                        </span>
                      </button>
                    </div>

                    {isOpen && (
                      <div
                        id={panelId}
                        className="border-t border-slate-200"
                      >
                        {list.length === 0 ? (
                          <p className="px-5 py-4 text-xs text-slate-500 sm:pl-12">
                            No sub-categories in this category.
                          </p>
                        ) : (
                          <div className="divide-y divide-slate-100">
                            {list.map((template) => (
                              <label
                                key={template._id}
                                className="flex min-h-12 cursor-pointer items-center gap-3 px-4 py-3 transition hover:bg-slate-50 sm:pl-12"
                              >
                                <input
                                  type="checkbox"
                                  className={`${focusRing} size-4 shrink-0 cursor-pointer rounded border-slate-300 accent-blue-700`}
                                  checked={selected.has(template._id)}
                                  onChange={() =>
                                    toggleTemplate(template._id)
                                  }
                                />

                                <span className="min-w-0 flex-1 text-sm font-medium leading-5 text-slate-700">
                                  {template.compliance_name}
                                </span>

                                {template.frequency && (
                                  <span className="shrink-0 rounded-md bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-500">
                                    {template.frequency}
                                  </span>
                                )}
                              </label>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>

        <footer className="shrink-0 border-t border-slate-200 bg-white px-4 py-4 sm:px-7">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <span
              aria-live="polite"
              className="flex items-center gap-2 text-sm text-slate-600"
            >
              <Layers aria-hidden="true" size={16} />
              <strong className="font-bold tabular-nums text-slate-950">
                {selected.size}
              </strong>
              sub-categories selected
            </span>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className={`${focusRing} min-h-11 rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-950`}
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleSave}
                disabled={save.isPending || !ready}
                className={`${focusRing} inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-950/10 transition hover:bg-blue-800 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50`}
              >
                {save.isPending ? (
                  <Loader2
                    aria-hidden="true"
                    size={16}
                    className="animate-spin"
                  />
                ) : (
                  <Save aria-hidden="true" size={16} />
                )}
                {save.isPending ? "Saving…" : "Save requirements"}
              </button>
            </div>
          </div>
        </footer>
      </section>

      <style>{`
        @keyframes reqSlide {
          from { transform: translateX(100%); }
          to { transform: translateX(0); }
        }

        @media (prefers-reduced-motion: reduce) {
          [class*="animate-[reqSlide"] {
            animation: none;
          }
        }
      `}</style>
    </div>
  );
};

export default PlantRequirements;