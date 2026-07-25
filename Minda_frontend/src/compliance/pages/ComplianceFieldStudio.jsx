import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  BellRing,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  Edit2,
  FileText, 
  Folder,
  Globe2,
  KeyRound,
  Loader2,
  Plus,
  Save,
  Settings2,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { useComplianceFields } from "../hooks/useComplianceFields";
import { useComplianceCatalog } from "../hooks/useComplianceCatalog";
import complianceApi from "../api";
import { EXPIRY_FIELD_KEY, DEFAULT_ALERT_DAYS } from "../constants";
import { FIELD_TYPES } from "../constants";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2";

const inputStyles = `${focusRing} mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm transition placeholder:text-slate-400 hover:border-slate-400 focus:border-blue-600 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500`;

const slugify = (value) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

const emptyForm = {
  label: "",
  field_key: "",
  field_type: "text",
  optionsText: "",
  is_required: false,
  is_important: false,
  placeholder: "",
  help_text: "",
  sort_order: 0,
  active: true,
  scope: "all", // all | category | pick | one
  category_id: "",
  template_id: "",
  template_ids: [],
  alertDays: DEFAULT_ALERT_DAYS,
  defaultValue: "", // admin-set value for admin-only fields (has_expiry/frequency/renewal)
};

// Fields whose value the plant head never fills — the super admin sets it here
// (stored as the field's default_value, then applied to every record).
const ADMIN_VALUE_KEYS = ["has_expiry", "frequency", "reprocess_timeline"];

const ComplianceFieldStudio = () => {
  const [searchParams] = useSearchParams();
  const preCategory = searchParams.get("category") || "";

  const { fieldsQuery, create, update, remove, bulkUpsert, bulkRemove } = useComplianceFields();
  const { categoriesQuery } = useComplianceCatalog();

  const templatesQuery = useQuery({
    queryKey: ["compliance-all-templates"],
    queryFn: () => complianceApi.allTemplates(),
  });

  const fields = (fieldsQuery.data ?? [])
    .slice()
    .sort(
      (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0),
    );

  const categories = categoriesQuery.data ?? [];
  const templates = templatesQuery.data ?? [];

  const catName = (id) =>
    categories.find((category) => category._id === id)?.name ||
    "Category";

  const [modal, setModal] = useState({
    open: false,
    editing: null,
  });
  const [form, setForm] = useState(emptyForm);
  const [expandedTemplates, setExpandedTemplates] = useState(new Set());
  const [expandedCategories, setExpandedCategories] = useState(new Set());
  const [deleteTarget, setDeleteTarget] = useState(null); // field pending deletion

  const set = (key, value) =>
    setForm((current) => ({ ...current, [key]: value }));

  const openCreate = () => {
    setForm({
      ...emptyForm,
      sort_order: fields.length + 1,
      scope: preCategory ? "category" : "all",
      category_id: preCategory,
    });
    setModal({ open: true, editing: null });
  };

  const openEdit = (field) => {
    setForm({
      label: field.label,
      field_key: field.field_key,
      field_type: field.field_type,
      optionsText: (field.options || [])
        .map((option) => option.label ?? option.value)
        .join("\n"),
      is_required: field.is_required,
      is_important: field.is_important,
      placeholder: field.placeholder || "",
      help_text: field.help_text || "",
      sort_order: field.sort_order ?? 0,
      active: field.active,
      scope: "one", // default: change just this sub-category
      category_id: field.category_id || "",
      template_id: field.template_id || "",
      template_ids: field.template_id ? [field.template_id] : [],
      alertDays: field.config?.alert_days_before || DEFAULT_ALERT_DAYS,
      defaultValue: field.default_value ?? "",
    });
    setModal({ open: true, editing: field });
  };

  const closeModal = () =>
    setModal({ open: false, editing: null });

  const needsOptions =
    form.field_type === "select" ||
    form.field_type === "multiselect";

  // The expiry field owns the alert window for its sub-category. Editing it here
  // lets an admin change how many days before expiry the plant head is notified.
  const isExpiryField =
    (modal.editing?.field_key || form.field_key) === EXPIRY_FIELD_KEY;

  // Admin-only fields expose a "Value" input so the super admin can set what the
  // plant head can't (renewal frequency, renewal-before, has-expiry).
  const isAdminValueField = ADMIN_VALUE_KEYS.includes(
    modal.editing?.field_key || form.field_key,
  );
  const valueOptionChoices = form.optionsText
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const handleSave = (event) => {
    event.preventDefault();

    const key = form.field_key || slugify(form.label);
    const options = needsOptions
      ? form.optionsText
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean)
          .map((line) => ({ value: line, label: line }))
      : undefined;

    // Scope guards
    if (form.scope === "category" && !form.category_id) {
      window.alert("Choose a category to apply this field to.");
      return;
    }
    if (!modal.editing && form.scope === "one" && !form.template_id) {
      window.alert("Choose a sub-category to add this field to.");
      return;
    }
    if (form.scope === "pick" && form.template_ids.length === 0) {
      window.alert("Choose at least one sub-category.");
      return;
    }

    // The field definition (scope ids are applied separately, per target).
    const definition = {
      label: form.label,
      field_key: key,
      field_type: form.field_type,
      options,
      is_required: form.is_required,
      is_important: form.is_important,
      placeholder: form.placeholder,
      help_text: form.help_text,
      sort_order: Number(form.sort_order) || 0,
      active: form.active,
    };

    // Only touch `config` for the expiry field — leaving it undefined elsewhere
    // preserves other type-specific settings (e.g. a file field's upload rules).
    if (isExpiryField) {
      definition.config = {
        alert_days_before:
          Number(form.alertDays) > 0
            ? Number(form.alertDays)
            : DEFAULT_ALERT_DAYS,
      };
    }

    // Admin-only fields: persist the value the super admin set (the plant head
    // never fills these — the record inherits this value).
    if (isAdminValueField) {
      definition.default_value = form.defaultValue === "" ? null : form.defaultValue;
    }

    const done = () => setModal({ open: false, editing: null });

    const scopeArgs =
      form.scope === "category"
        ? { category_ids: [form.category_id] }
        : form.scope === "pick"
          ? { template_ids: form.template_ids }
          : {}; // "all"

    if (form.scope === "one") {
      // Single sub-category — update this row (edit) or create one (add).
      if (modal.editing) {
        update.mutate({ id: modal.editing._id, data: definition }, { onSuccess: done });
      } else {
        create.mutate({ ...definition, template_id: form.template_id }, { onSuccess: done });
      }
    } else {
      // Many sub-categories — upsert across the chosen scope. When editing,
      // match on the ORIGINAL key so a rename still targets the right rows.
      bulkUpsert.mutate(
        {
          field_key: modal.editing ? modal.editing.field_key : key,
          definition,
          ...scopeArgs,
        },
        { onSuccess: done },
      );
    }
  };

  const handleDelete = (field) => {
    if (field.is_system) {
      window.alert(
        "System fields can't be deleted — deactivate instead.",
      );
      return;
    }
    // Open the scope picker (this sub-category / a whole category / everywhere).
    setDeleteTarget(field);
  };

  const runScopedDelete = ({ mode, field, category_ids, template_ids }) => {
    const done = () => setDeleteTarget(null);
    if (mode === "one") {
      remove.mutate(field._id, { onSuccess: done });
    } else if (mode === "category") {
      bulkRemove.mutate({ field_key: field.field_key, category_ids }, { onSuccess: done });
    } else if (mode === "pick") {
      bulkRemove.mutate({ field_key: field.field_key, template_ids }, { onSuccess: done });
    } else {
      bulkRemove.mutate({ field_key: field.field_key }, { onSuccess: done });
    }
  };

  const global = fields.filter(
    (field) => !field.category_id && !field.template_id,
  );
  const byCat = {};
  const byTpl = {};

  fields.forEach((field) => {
    if (field.template_id) {
      (byTpl[field.template_id] ||= []).push(field);
    } else if (field.category_id) {
      (byCat[field.category_id] ||= []).push(field);
    }
  });

  const templatesForCat = templates.filter(
    (template) => template.category_id === form.category_id,
  );

  const isLoading =
    fieldsQuery.isLoading ||
    categoriesQuery.isLoading ||
    templatesQuery.isLoading;


  return (
    <main className="min-h-screen bg-slate-50">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
        {/* Strong page hierarchy with responsive, touch-friendly actions. */}
        <header className="flex flex-col gap-6 border-b border-slate-200 pb-7 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex items-start gap-4">
            <Link
              to="/compliance"
              aria-label="Back to compliance"
              className={`${focusRing} mt-0.5 inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:border-slate-300 hover:text-slate-950`}
            >
              <ArrowLeft aria-hidden="true" size={19} />
            </Link>

            <div>
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-blue-700">
                <Settings2 aria-hidden="true" size={14} />
                Compliance setup
              </p>
              <h1 className="mt-2 text-balance text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
                Field Studio
              </h1>
              <p className="mt-2 max-w-2xl text-pretty text-sm leading-6 text-slate-600">
                Configure the fields displayed across global,
                category and sub-category compliance forms.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openCreate}
            className={`${focusRing} inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-950/10 transition hover:bg-blue-800 active:translate-y-px lg:self-auto`}
          >
            <Plus aria-hidden="true" size={18} />
            Add field
          </button>
        </header>

        {/* Compact metrics make the configuration scope easier to scan. */}
        <section
          aria-label="Field summary"
          className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-3"
        >
          <SummaryCard
            icon={<Settings2 aria-hidden="true" size={19} />}
            label="Total fields"
            value={fields.length}
          />
          <SummaryCard
            icon={<Folder aria-hidden="true" size={19} />}
            label="Category forms"
            value={categories.length}
          />
          <SummaryCard
            icon={<FileText aria-hidden="true" size={19} />}
            label="Sub-categories"
            value={templates.length}
          />
        </section>

        <section
          aria-label="Compliance fields"
          className="mt-8 flex flex-col gap-6"
        >
          {isLoading ? (
            <div
              role="status"
              className="flex min-h-64 items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white text-sm text-slate-500 shadow-sm"
            >
              <Loader2
                aria-hidden="true"
                size={22}
                className="animate-spin text-blue-700"
              />
              Loading field configuration…
            </div>
          ) : fields.length === 0 ? (
            <EmptyState onCreate={openCreate} />
          ) : (
            <>
              {/* Legacy shared scopes — normally empty now that every
                  sub-category owns its fields, but shown if any still exist. */}
              {global.length > 0 && (
                <FieldGroup
                  icon={<Globe2 size={17} />}
                  title="Global fields"
                  subtitle="Shown on every compliance form"
                  items={global}
                  onEdit={openEdit}
                  onDelete={handleDelete}
                />
              )}

              {Object.entries(byCat).map(([categoryId, items]) => (
                <FieldGroup
                  key={categoryId}
                  icon={<Folder size={17} />}
                  title={catName(categoryId)}
                  subtitle="Category-scoped fields"
                  items={items}
                  onEdit={openEdit}
                  onDelete={handleDelete}
                />
              ))}

              <CategoryFieldsTree
                categories={categories}
                templates={templates}
                byTpl={byTpl}
                expandedCategories={expandedCategories}
                setExpandedCategories={setExpandedCategories}
                expandedTemplates={expandedTemplates}
                setExpandedTemplates={setExpandedTemplates}
                onEdit={openEdit}
                onDelete={handleDelete}
              />
            </>
          )}
        </section>
      </div>

      {deleteTarget && (
        <DeleteFieldModal
          field={deleteTarget}
          fields={fields}
          templates={templates}
          categories={categories}
          busy={remove.isPending || bulkRemove.isPending}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={runScopedDelete}
        />
      )}

      {modal.open && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeModal();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="field-editor-title"
            aria-describedby="field-editor-description"
            className="flex h-full w-full max-w-lg animate-[drawerEnter_240ms_ease-out] flex-col bg-white shadow-2xl"
          >
            <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 px-5 py-5 sm:px-7">
              <div className="flex items-start gap-3">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 ring-1 ring-blue-100">
                  {modal.editing ? (
                    <Edit2 aria-hidden="true" size={19} />
                  ) : (
                    <Plus aria-hidden="true" size={20} />
                  )}
                </span>

                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-blue-700">
                    Field configuration
                  </p>
                  <h2
                    id="field-editor-title"
                    className="mt-1 text-xl font-bold tracking-tight text-slate-950"
                  >
                    {modal.editing ? "Edit field" : "Add field"}
                  </h2>
                  <p
                    id="field-editor-description"
                    className="mt-1 text-sm leading-5 text-slate-500"
                  >
                    Configure how and where this field appears.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={closeModal}
                aria-label="Close field editor"
                className={`${focusRing} inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-950`}
              >
                <X aria-hidden="true" size={19} />
              </button>
            </header>

            <form
              className="flex min-h-0 flex-1 flex-col"
              onSubmit={handleSave}
            >
              <div className="scrollbar-thin flex-1 overflow-y-auto px-5 py-6 sm:px-7">
                <div className="flex flex-col gap-5">
                  <FormSection
                    title="Field details"
                    description="Define the field’s label, key and input behavior."
                  >
                    <FieldLabel label="Label" required>
                      <input
                        className={inputStyles}
                        value={form.label}
                        onChange={(event) =>
                          set("label", event.target.value)
                        }
                        required
                      />
                    </FieldLabel>

                    <FieldLabel
                      label="Field key"
                      hint={
                        modal.editing?.is_system
                          ? "System field — this key is locked."
                          : "Generated from the label when left blank."
                      }
                    >
                      <input
                        className={`${inputStyles} font-mono`}
                        value={form.field_key}
                        disabled={modal.editing?.is_system}
                        onChange={(event) =>
                          set(
                            "field_key",
                            slugify(event.target.value),
                          )
                        }
                        placeholder={
                          form.label
                            ? slugify(form.label)
                            : "e.g. purpose"
                        }
                      />
                    </FieldLabel>

                    <FieldLabel label="Input type">
                      <select
                        className={inputStyles}
                        value={form.field_type}
                        onChange={(event) =>
                          set("field_type", event.target.value)
                        }
                      >
                        {FIELD_TYPES.map((type) => (
                          <option
                            key={type.value}
                            value={type.value}
                          >
                            {type.label}
                          </option>
                        ))}
                      </select>
                    </FieldLabel>

                    {needsOptions && (
                      <FieldLabel
                        label="Dropdown options"
                        hint="Enter one option per line."
                      >
                        <textarea
                          className={`${inputStyles} min-h-28 resize-y leading-6`}
                          rows={4}
                          value={form.optionsText}
                          onChange={(event) =>
                            set("optionsText", event.target.value)
                          }
                          placeholder={"Option A\nOption B"}
                        />
                      </FieldLabel>
                    )}

                    {isExpiryField && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-amber-800">
                          <BellRing aria-hidden="true" size={13} />
                          Expiry alert
                        </p>
                        <div className="mt-2">
                          <FieldLabel
                            label="Notify the plant head this many days before expiry"
                            hint="Default 30. The certificate also flags as “Due Soon” inside this window."
                          >
                            <input
                              type="number"
                              min="1"
                              max="365"
                              className={inputStyles}
                              value={form.alertDays}
                              onChange={(event) =>
                                set("alertDays", event.target.value)
                              }
                            />
                          </FieldLabel>
                        </div>
                        <p className="mt-2 text-[11px] leading-5 text-amber-700">
                          Applied to whichever sub-categories you pick below. The head
                          assigned to each plant is notified in real time once a certificate
                          enters this window.
                        </p>
                      </div>
                    )}

                    {isAdminValueField && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
                        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-emerald-800">
                          <ShieldCheck aria-hidden="true" size={13} />
                          Value on every form
                        </p>
                        <p className="mt-1 mb-2 text-[11px] leading-5 text-emerald-700">
                          Plant heads don’t fill this field — set the value here and every
                          compliance record inherits it. You can change it anytime.
                        </p>
                        {form.field_type === "checkbox" ? (
                          <Toggle
                            label={form.defaultValue === "true" ? "Yes — has an expiry date" : "No — never expires"}
                            description="Whether records of this compliance capture an expiry date."
                            checked={form.defaultValue === "true"}
                            onChange={(value) => set("defaultValue", value ? "true" : "false")}
                          />
                        ) : form.field_type === "select" ? (
                          <FieldLabel label="Selected value">
                            <select
                              className={inputStyles}
                              value={form.defaultValue}
                              onChange={(event) => set("defaultValue", event.target.value)}
                            >
                              <option value="">— not set —</option>
                              {valueOptionChoices.map((choice) => (
                                <option key={choice} value={choice}>{choice}</option>
                              ))}
                            </select>
                          </FieldLabel>
                        ) : (
                          <FieldLabel label="Value">
                            <input
                              className={inputStyles}
                              value={form.defaultValue}
                              onChange={(event) => set("defaultValue", event.target.value)}
                              placeholder="e.g. 30 days"
                            />
                          </FieldLabel>
                        )}
                      </div>
                    )}
                  </FormSection>

                  <FormSection
                    title="Apply to"
                    description={
                      modal.editing
                        ? "Apply this change to one or many sub-category forms."
                        : "Choose which compliance forms get this field."
                    }
                  >
                    <FieldLabel
                      label="Scope"
                      hint="Where this field is added or updated."
                    >
                      <select
                        className={inputStyles}
                        value={form.scope}
                        onChange={(event) => set("scope", event.target.value)}
                      >
                        <option value="one">
                          {modal.editing
                            ? "Only this sub-category"
                            : "A single sub-category"}
                        </option>
                        <option value="category">
                          All sub-categories in a category
                        </option>
                        <option value="all">Every sub-category</option>
                        <option value="pick">Choose sub-categories…</option>
                      </select>
                    </FieldLabel>

                    {/* editing one → show which sub-category is affected */}
                    {modal.editing && form.scope === "one" && (
                      <p className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                        Applies to{" "}
                        <span className="font-semibold text-slate-800">
                          {(() => {
                            const t = templates.find(
                              (x) => x._id === modal.editing.template_id,
                            );
                            return t
                              ? `${t.form_code ? `${t.form_code} · ` : ""}${t.compliance_name}`
                              : "this sub-category";
                          })()}
                        </span>
                      </p>
                    )}

                    {/* category selector: for "category" scope, or to narrow the
                        single-template picker when adding to one */}
                    {(form.scope === "category" ||
                      (!modal.editing && form.scope === "one")) && (
                      <FieldLabel label="Category">
                        <select
                          className={inputStyles}
                          value={form.category_id}
                          onChange={(event) => {
                            set("category_id", event.target.value);
                            set("template_id", "");
                          }}
                        >
                          <option value="">Select category</option>
                          {categories.map((category) => (
                            <option key={category._id} value={category._id}>
                              {category.code ? `${category.code}. ` : ""}
                              {category.name}
                            </option>
                          ))}
                        </select>
                      </FieldLabel>
                    )}

                    {/* single sub-category picker when adding to one */}
                    {!modal.editing && form.scope === "one" && (
                      <FieldLabel label="Sub-category compliance">
                        <select
                          className={inputStyles}
                          value={form.template_id}
                          onChange={(event) =>
                            set("template_id", event.target.value)
                          }
                          disabled={!form.category_id}
                        >
                          <option value="">Select sub-category</option>
                          {templatesForCat.map((template) => (
                            <option key={template._id} value={template._id}>
                              {template.form_code
                                ? `${template.form_code} · `
                                : ""}
                              {template.compliance_name}
                            </option>
                          ))}
                        </select>
                      </FieldLabel>
                    )}

                    {/* hand-pick checklist */}
                    {form.scope === "pick" && (
                      <FieldLabel label="Sub-categories">
                        <TemplateChecklist
                          templates={templates}
                          categories={categories}
                          selected={form.template_ids}
                          onChange={(ids) => set("template_ids", ids)}
                        />
                      </FieldLabel>
                    )}

                    {modal.editing &&
                      form.scope !== "one" &&
                      CORE_KEYS.has(modal.editing.field_key) && (
                        <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
                          <AlertCircle
                            size={14}
                            className="mt-0.5 shrink-0"
                            aria-hidden="true"
                          />
                          This is a core field. Applying changes across many forms can
                          affect expiry status, alerts or certificate uploads.
                        </p>
                      )}
                  </FormSection>

                  <FormSection
                    title="Display options"
                    description="Add supporting text and configure field priority."
                  >
                    <FieldLabel label="Placeholder">
                      <input
                        className={inputStyles}
                        value={form.placeholder}
                        onChange={(event) =>
                          set("placeholder", event.target.value)
                        }
                      />
                    </FieldLabel>

                    <FieldLabel label="Sort order">
                      <input
                        type="number"
                        className={inputStyles}
                        value={form.sort_order}
                        onChange={(event) =>
                          set("sort_order", event.target.value)
                        }
                      />
                    </FieldLabel>

                    <div className="flex flex-col gap-3">
                      <Toggle
                        label="Required"
                        description="Users must complete this field."
                        checked={form.is_required}
                        onChange={(value) =>
                          set("is_required", value)
                        }
                      />
                      <Toggle
                        label="Important field"
                        description="Mark this as key compliance information."
                        checked={form.is_important}
                        onChange={(value) =>
                          set("is_important", value)
                        }
                      />
                      <Toggle
                        label="Active"
                        description="Display this field on applicable forms."
                        checked={form.active}
                        onChange={(value) =>
                          set("active", value)
                        }
                      />
                    </div>
                  </FormSection>
                </div>
              </div>

              <footer className="flex shrink-0 items-center justify-end gap-3 border-t border-slate-200 bg-white px-5 py-4 sm:px-7">
                <button
                  type="button"
                  onClick={closeModal}
                  className={`${focusRing} min-h-11 rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-950`}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={create.isPending || update.isPending || bulkUpsert.isPending}
                  className={`${focusRing} inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-950/10 transition hover:bg-blue-800 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60`}
                >
                  {create.isPending || update.isPending || bulkUpsert.isPending ? (
                    <Loader2
                      aria-hidden="true"
                      size={17}
                      className="animate-spin"
                    />
                  ) : (
                    <Save aria-hidden="true" size={17} />
                  )}
                  {modal.editing ? "Update field" : "Create field"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}

      <style>{`
        @keyframes drawerEnter {
          from { transform: translateX(100%); }
          to { transform: translateX(0); }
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

        @media (prefers-reduced-motion: reduce) {
          [class*="animate-[drawerEnter"] {
            animation: none;
          }
        }
      `}</style>
    </main>
  );
};

const SummaryCard = ({ icon, label, value }) => (
  <article className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
    <span className="flex size-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700 ring-1 ring-blue-100">
      {icon}
    </span>
    <div>
      <p className="text-2xl font-bold leading-none tabular-nums text-slate-950">
        {value}
      </p>
      <p className="mt-1.5 text-sm font-medium text-slate-500">
        {label}
      </p>
    </div>
  </article>
);

const FormSection = ({ title, description, children }) => (
  <fieldset className="rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
    <legend className="sr-only">{title}</legend>
    <div className="mb-5">
      <h3 className="text-sm font-bold text-slate-900">{title}</h3>
      <p className="mt-1 text-xs leading-5 text-slate-500">
        {description}
      </p>
    </div>
    <div className="flex flex-col gap-4">{children}</div>
  </fieldset>
);

const FieldLabel = ({ label, required, hint, children }) => (
  <label className="block">
    <span className="text-sm font-semibold text-slate-700">
      {label}
      {required && (
        <>
          <span aria-hidden="true" className="ml-1 text-red-600">
            *
          </span>
          <span className="sr-only"> required</span>
        </>
      )}
    </span>
    {hint && (
      <span className="mt-0.5 block text-xs leading-5 text-slate-500">
        {hint}
      </span>
    )}
    {children}
  </label>
);

const Toggle = ({
  label,
  description,
  checked,
  onChange,
}) => (
  <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3 transition hover:border-slate-300">
    <span className="min-w-0">
      <span className="block text-sm font-semibold text-slate-800">
        {label}
      </span>
      <span className="mt-0.5 block text-xs leading-5 text-slate-500">
        {description}
      </span>
    </span>

    <span className="relative inline-flex shrink-0">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="peer sr-only"
      />
      <span
        className={`${focusRing} h-6 w-11 rounded-full bg-slate-300 transition peer-checked:bg-blue-700 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-600 peer-focus-visible:ring-offset-2`}
      />
      <span className="pointer-events-none absolute left-1 top-1 size-4 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-5" />
    </span>
  </label>
);

const FieldGroup = ({
  icon,
  title,
  subtitle,
  items,
  onEdit,
  onDelete,
}) => {
  if (!items.length) return null;

  return (
    <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <header className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-slate-50 px-4 py-4 sm:px-5">
        <span className="flex size-9 items-center justify-center rounded-xl bg-white text-blue-700 shadow-sm ring-1 ring-slate-200">
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-bold text-slate-900">
            {title}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {subtitle}
          </p>
        </div>
        <span className="rounded-full bg-slate-200 px-2.5 py-1 text-xs font-bold tabular-nums text-slate-600">
          {items.length}
        </span>
      </header>

      {/* Mobile cards replace the wide table on small screens. */}
      <div className="divide-y divide-slate-100 md:hidden">
        {items.map((field) => (
          <FieldMobileCard
            key={field._id}
            field={field}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        ))}
      </div>

      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[720px] text-left">
          <thead>
            <tr className="border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-500">
              <th scope="col" className="px-5 py-3">
                Field
              </th>
              <th scope="col" className="px-5 py-3">
                Type
              </th>
              <th scope="col" className="px-5 py-3">
                Attributes
              </th>
              <th scope="col" className="px-5 py-3 text-right">
                Actions
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 text-sm">
            {items.map((field) => (
              <tr
                key={field._id}
                className={`transition hover:bg-slate-50 ${
                  !field.active ? "opacity-55" : ""
                }`}
              >
                <td className="px-5 py-4">
                  <p className="font-semibold text-slate-900">
                    {field.label}
                  </p>
                  <p className="mt-1 font-mono text-xs text-slate-500">
                    {field.field_key}
                  </p>
                </td>

                <td className="px-5 py-4">
                  <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                    {field.field_type}
                  </span>
                </td>

                <td className="px-5 py-4">
                  <FieldTags field={field} />
                </td>

                <td className="px-5 py-4">
                  <FieldActions
                    field={field}
                    onEdit={onEdit}
                    onDelete={onDelete}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  );
};

const FieldMobileCard = ({
  field,
  onEdit,
  onDelete,
}) => (
  <div
    className={`p-4 ${!field.active ? "opacity-55" : ""}`}
  >
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-slate-900">
          {field.label}
        </p>
        <p className="mt-1 truncate font-mono text-xs text-slate-500">
          {field.field_key}
        </p>
      </div>
      <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
        {field.field_type}
      </span>
    </div>

    <div className="mt-3 flex items-end justify-between gap-4">
      <FieldTags field={field} />
      <FieldActions
        field={field}
        onEdit={onEdit}
        onDelete={onDelete}
      />
    </div>
  </div>
);

const FieldTags = ({ field }) => (
  <div className="flex flex-wrap gap-1.5">
    {field.is_required && (
      <span className="rounded-md bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-700">
        Required
      </span>
    )}
    {field.is_important && (
      <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-700">
        <KeyRound aria-hidden="true" size={10} />
        Key
      </span>
    )}
    {field.is_system && (
      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-600">
        <ShieldCheck aria-hidden="true" size={10} />
        System
      </span>
    )}
    {!field.active && (
      <span className="rounded-md bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-500">
        Inactive
      </span>
    )}
  </div>
);

const FieldActions = ({
  field,
  onEdit,
  onDelete,
}) => (
  <div className="flex justify-end gap-1">
    <button
      type="button"
      onClick={() => onEdit(field)}
      aria-label={`Edit ${field.label}`}
      className={`${focusRing} inline-flex size-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-blue-50 hover:text-blue-700`}
    >
      <Edit2 aria-hidden="true" size={16} />
    </button>

    <button
      type="button"
      onClick={() => onDelete(field)}
      aria-label={`Delete ${field.label}`}
      title={
        field.is_system
          ? "System fields cannot be deleted"
          : "Delete field"
      }
      className={`${focusRing} inline-flex size-9 items-center justify-center rounded-lg transition ${
        field.is_system
          ? "cursor-not-allowed text-slate-300"
          : "text-slate-500 hover:bg-red-50 hover:text-red-700"
      }`}
    >
      <Trash2 aria-hidden="true" size={16} />
    </button>
  </div>
);

const EmptyState = ({ onCreate }) => (
  <div className="flex min-h-72 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 text-center">
    <span className="flex size-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
      <AlertCircle aria-hidden="true" size={25} />
    </span>
    <h2 className="mt-4 text-base font-bold text-slate-900">
      No fields configured
    </h2>
    <p className="mt-1 max-w-sm text-sm leading-6 text-slate-500">
      Create your first field to start collecting structured
      compliance information.
    </p>
    <button
      type="button"
      onClick={onCreate}
      className={`${focusRing} mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800`}
    >
      <Plus aria-hidden="true" size={17} />
      Add first field
    </button>
  </div>
);

// Dedicated accordion keeps large sub-category configurations easy to scan.
/* One sub-category row: click to reveal that sub-category's own fields. */
const SubcategoryAccordion = ({
  template,
  items,
  expanded,
  setExpanded,
  onEdit,
  onDelete,
}) => {
  const isOpen = expanded.has(template._id);
  const panelId = `subcategory-fields-${template._id}`;
  const activeCount = items.filter((field) => field.active).length;

  const toggle = () => {
    setExpanded((current) => {
      const next = new Set(current);
      next.has(template._id)
        ? next.delete(template._id)
        : next.add(template._id);
      return next;
    });
  };

  return (
    <article
      className={`overflow-hidden rounded-xl border bg-white transition ${
        isOpen
          ? "border-blue-200 shadow-md shadow-slate-950/5"
          : "border-slate-200 shadow-sm hover:border-slate-300"
      }`}
    >
      <button
        type="button"
        onClick={toggle}
        aria-expanded={isOpen}
        aria-controls={panelId}
        className={`${focusRing} flex w-full items-center gap-3 px-4 py-3.5 text-left sm:px-5`}
      >
        <span
          className={`flex size-9 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold ${
            isOpen ? "bg-blue-700 text-white" : "bg-blue-50 text-blue-700"
          }`}
        >
          {template.form_code || "—"}
        </span>

        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-slate-900">
            {template.compliance_name}
          </span>
          <span className="mt-1 block text-xs text-slate-500">
            {activeCount} active of {items.length} total fields
          </span>
        </span>

        <span className="hidden rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold tabular-nums text-slate-600 sm:inline-flex">
          {items.length} {items.length === 1 ? "field" : "fields"}
        </span>
        <ChevronDown
          aria-hidden="true"
          size={18}
          className={`shrink-0 text-slate-400 transition-transform duration-200 ${
            isOpen ? "rotate-180 text-blue-700" : ""
          }`}
        />
      </button>

      {isOpen && (
        <div id={panelId} className="border-t border-slate-200 bg-white p-3 sm:p-4">
          {items.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              No fields on this sub-category yet.
            </p>
          ) : (
            <FieldGroup
              icon={<FileText size={17} />}
              title={template.compliance_name}
              subtitle="Fields used only in this sub-category"
              items={items}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          )}
        </div>
      )}
    </article>
  );
};

/* Category ▸ Sub-category ▸ Fields.
   Expand "Form A" to see its sub-categories, then a sub-category for its fields. */
const CategoryFieldsTree = ({
  categories,
  templates,
  byTpl,
  expandedCategories,
  setExpandedCategories,
  expandedTemplates,
  setExpandedTemplates,
  onEdit,
  onDelete,
}) => {
  const cats = [...categories].sort((a, b) =>
    (a.code || "").localeCompare(b.code || ""),
  );
  if (!cats.length) return null;

  const templatesOf = (categoryId) =>
    templates
      .filter((t) => t.category_id === categoryId)
      .sort((a, b) =>
        (a.form_code || "").localeCompare(b.form_code || "", undefined, {
          numeric: true,
        }),
      );

  const fieldCountOf = (categoryId) =>
    templatesOf(categoryId).reduce(
      (sum, t) => sum + (byTpl[t._id]?.length || 0),
      0,
    );

  const allOpen = cats.every((c) => expandedCategories.has(c._id));
  const toggleCat = (id) =>
    setExpandedCategories((current) => {
      const next = new Set(current);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  const toggleAll = () =>
    setExpandedCategories(allOpen ? new Set() : new Set(cats.map((c) => c._id)));

  const totalFields = cats.reduce((s, c) => s + fieldCountOf(c._id), 0);

  return (
    <section
      aria-labelledby="category-fields-title"
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
    >
      <header className="flex flex-col gap-4 border-b border-slate-200 bg-slate-50 px-4 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white shadow-sm">
            <Folder aria-hidden="true" size={18} />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="category-fields-title" className="text-sm font-bold text-slate-950">
                Fields by category form
              </h2>
              <span className="rounded-full bg-blue-100 px-2.5 py-1 text-xs font-bold tabular-nums text-blue-700">
                {cats.length} categories
              </span>
            </div>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              {templates.length} sub-categories · {totalFields} fields in total
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleAll}
          aria-expanded={allOpen}
          className={`${focusRing} inline-flex min-h-10 items-center justify-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-100 sm:self-auto`}
        >
          {allOpen ? (
            <ChevronsDownUp aria-hidden="true" size={15} />
          ) : (
            <ChevronsUpDown aria-hidden="true" size={15} />
          )}
          {allOpen ? "Collapse all" : "Expand all"}
        </button>
      </header>

      <div className="flex flex-col gap-3 bg-slate-50/60 p-3 sm:p-4">
        {cats.map((cat) => {
          const catTemplates = templatesOf(cat._id);
          const isOpen = expandedCategories.has(cat._id);
          const panelId = `category-fields-${cat._id}`;

          return (
            <article
              key={cat._id}
              className={`overflow-hidden rounded-xl border bg-white transition ${
                isOpen
                  ? "border-blue-300 shadow-md shadow-slate-950/5"
                  : "border-slate-200 shadow-sm hover:border-slate-300"
              }`}
            >
              <button
                type="button"
                onClick={() => toggleCat(cat._id)}
                aria-expanded={isOpen}
                aria-controls={panelId}
                className={`${focusRing} flex w-full items-center gap-3 px-4 py-4 text-left sm:px-5`}
              >
                <span
                  className={`shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-bold uppercase tracking-wide ${
                    isOpen ? "bg-blue-700 text-white" : "bg-blue-50 text-blue-700"
                  }`}
                >
                  Form {cat.code}
                </span>

                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-slate-900">
                    {cat.name}
                  </span>
                  <span className="mt-1 block text-xs text-slate-500">
                    {catTemplates.length} sub-categories · {fieldCountOf(cat._id)} fields
                  </span>
                </span>

                <ChevronDown
                  aria-hidden="true"
                  size={18}
                  className={`shrink-0 text-slate-400 transition-transform duration-200 ${
                    isOpen ? "rotate-180 text-blue-700" : ""
                  }`}
                />
              </button>

              {isOpen && (
                <div
                  id={panelId}
                  className="flex flex-col gap-2.5 border-t border-slate-200 bg-slate-50/70 p-3 sm:p-4"
                >
                  {catTemplates.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-400">
                      No sub-categories in this category form yet.
                    </p>
                  ) : (
                    catTemplates.map((t) => (
                      <SubcategoryAccordion
                        key={t._id}
                        template={t}
                        items={byTpl[t._id] || []}
                        expanded={expandedTemplates}
                        setExpanded={setExpandedTemplates}
                        onEdit={onEdit}
                        onDelete={onDelete}
                      />
                    ))
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
};

/* Keys the app depends on — deleting them widely is allowed but flagged. */
const CORE_KEYS = new Set([
  "compliance_name",
  "category_id",
  "expiry_date",
  "has_expiry",
  "certificate_doc",
]);

/* Checklist of every sub-category (grouped by category form) for hand-picking
   which forms a field is added to / updated on / removed from. */
const TemplateChecklist = ({ templates, categories, selected, onChange }) => {
  const grouped = categories
    .map((c) => ({
      category: c,
      items: templates
        .filter((t) => t.category_id === c._id)
        .sort((a, b) =>
          (a.form_code || "").localeCompare(b.form_code || "", undefined, { numeric: true }),
        ),
    }))
    .filter((g) => g.items.length);

  const sel = new Set(selected);
  const toggle = (id) =>
    onChange(sel.has(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70">
      <div className="flex items-center justify-between px-3.5 py-2 text-xs">
        <span className="font-semibold text-slate-600">
          {selected.length} of {templates.length} selected
        </span>
        <span className="flex gap-2">
          <button
            type="button"
            onClick={() => onChange(templates.map((t) => t._id))}
            className="font-semibold text-blue-700 hover:underline"
          >
            Select all
          </button>
          <button
            type="button"
            onClick={() => onChange([])}
            className="font-semibold text-slate-500 hover:underline"
          >
            Clear
          </button>
        </span>
      </div>
      <div className="max-h-52 overflow-y-auto border-t border-slate-200 p-2">
        {grouped.map((g) => (
          <div key={g.category._id} className="mb-2 last:mb-0">
            <p className="px-1.5 py-1 text-[11px] font-bold uppercase tracking-wide text-slate-400">
              Form {g.category.code} · {g.category.name}
            </p>
            {g.items.map((t) => (
              <label
                key={t._id}
                className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-white"
              >
                <input
                  type="checkbox"
                  checked={sel.has(t._id)}
                  onChange={() => toggle(t._id)}
                  className="size-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="font-mono text-[11px] font-bold text-slate-400">
                  {t.form_code}
                </span>
                <span className="truncate text-sm text-slate-700">{t.compliance_name}</span>
              </label>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};

/* One selectable scope row in the delete modal. */
const ScopeOption = ({ active, icon, title, subtitle, disabled, onSelect }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onSelect}
    className={`${focusRing} flex w-full items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${
      active
        ? "border-red-300 bg-red-50/70 ring-1 ring-red-200"
        : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
    }`}
  >
    <span
      className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg ${
        active ? "bg-red-600 text-white" : "bg-slate-100 text-slate-500"
      }`}
    >
      {icon}
    </span>
    <span className="min-w-0 flex-1">
      <span className="block text-sm font-semibold text-slate-900">{title}</span>
      <span className="mt-0.5 block text-xs text-slate-500">{subtitle}</span>
    </span>
    <span
      className={`mt-1 size-4 shrink-0 rounded-full border-2 ${
        active ? "border-red-600 bg-red-600 ring-2 ring-red-200" : "border-slate-300"
      }`}
    />
  </button>
);

/* Delete-scope picker: remove a field from just this sub-category, a whole
   category form, everywhere, or a hand-picked set. */
const DeleteFieldModal = ({ field, fields, templates, categories, busy, onCancel, onConfirm }) => {
  const tplById = new Map(templates.map((t) => [t._id, t]));
  const catById = new Map(categories.map((c) => [c._id, c]));

  // Every sub-category (template) that currently carries this field_key.
  const affectedTemplates = [
    ...new Map(
      fields
        .filter((f) => f.field_key === field.field_key && f.template_id)
        .map((f) => tplById.get(f.template_id))
        .filter(Boolean)
        .map((t) => [t._id, t]),
    ).values(),
  ];

  const thisTpl = tplById.get(field.template_id);
  const thisCat = thisTpl ? catById.get(thisTpl.category_id) : null;
  const inThisCat = affectedTemplates.filter((t) => thisTpl && t.category_id === thisTpl.category_id);

  const grouped = categories
    .map((c) => ({
      category: c,
      items: affectedTemplates
        .filter((t) => t.category_id === c._id)
        .sort((a, b) =>
          (a.form_code || "").localeCompare(b.form_code || "", undefined, { numeric: true }),
        ),
    }))
    .filter((g) => g.items.length);

  const [mode, setMode] = useState(thisTpl ? "one" : "all");
  const [picked, setPicked] = useState(() => new Set(thisTpl ? [thisTpl._id] : []));

  const togglePick = (id) =>
    setPicked((cur) => {
      const next = new Set(cur);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const targetCount =
    mode === "one" ? 1 : mode === "category" ? inThisCat.length : mode === "pick" ? picked.size : affectedTemplates.length;

  const canConfirm = !busy && targetCount > 0;

  const confirm = () => {
    if (!canConfirm) return;
    onConfirm({
      mode,
      field,
      category_ids: thisCat ? [thisCat._id] : [],
      template_ids: [...picked],
    });
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      onMouseDown={(e) => e.target === e.currentTarget && onCancel()}
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-black/5">
        {/* header */}
        <div className="flex items-start gap-3 border-b border-slate-100 px-5 py-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-red-100 text-red-600">
            <Trash2 size={18} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-bold text-slate-950">Delete field</h2>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              <span className="font-semibold text-slate-700">{field.label}</span>
              <span className="font-mono text-slate-400"> · {field.field_key}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close"
            className={`${focusRing} rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700`}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {/* options */}
        <div className="flex flex-col gap-2.5 overflow-y-auto px-5 py-4">
          <p className="text-xs font-medium text-slate-500">
            This field exists on{" "}
            <span className="font-bold text-slate-700">{affectedTemplates.length}</span> sub-categor
            {affectedTemplates.length === 1 ? "y" : "ies"}. Where should it be removed?
          </p>

          {thisTpl && (
            <ScopeOption
              active={mode === "one"}
              onSelect={() => setMode("one")}
              icon={<FileText size={16} aria-hidden="true" />}
              title="Only this sub-category"
              subtitle={`${thisTpl.form_code || "—"} · ${thisTpl.compliance_name}`}
            />
          )}
          {thisCat && (
            <ScopeOption
              active={mode === "category"}
              onSelect={() => setMode("category")}
              icon={<Folder size={16} aria-hidden="true" />}
              title={`All sub-categories in Form ${thisCat.code}`}
              subtitle={`${thisCat.name} · ${inThisCat.length} sub-categor${inThisCat.length === 1 ? "y" : "ies"}`}
            />
          )}
          <ScopeOption
            active={mode === "all"}
            onSelect={() => setMode("all")}
            icon={<Globe2 size={16} aria-hidden="true" />}
            title="Every sub-category"
            subtitle={`Remove from all ${affectedTemplates.length} form${affectedTemplates.length === 1 ? "" : "s"} that have this field`}
          />
          <ScopeOption
            active={mode === "pick"}
            onSelect={() => setMode("pick")}
            icon={<Settings2 size={16} aria-hidden="true" />}
            title="Choose sub-categories…"
            subtitle="Hand-pick exactly which forms to remove it from"
          />

          {/* checklist for the "choose" mode */}
          {mode === "pick" && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70">
              <div className="flex items-center justify-between px-3.5 py-2 text-xs">
                <span className="font-semibold text-slate-600">
                  {picked.size} of {affectedTemplates.length} selected
                </span>
                <span className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPicked(new Set(affectedTemplates.map((t) => t._id)))}
                    className="font-semibold text-blue-700 hover:underline"
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    onClick={() => setPicked(new Set())}
                    className="font-semibold text-slate-500 hover:underline"
                  >
                    Clear
                  </button>
                </span>
              </div>
              <div className="max-h-52 overflow-y-auto border-t border-slate-200 p-2">
                {grouped.map((g) => (
                  <div key={g.category._id} className="mb-2 last:mb-0">
                    <p className="px-1.5 py-1 text-[11px] font-bold uppercase tracking-wide text-slate-400">
                      Form {g.category.code} · {g.category.name}
                    </p>
                    {g.items.map((t) => (
                      <label
                        key={t._id}
                        className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-white"
                      >
                        <input
                          type="checkbox"
                          checked={picked.has(t._id)}
                          onChange={() => togglePick(t._id)}
                          className="size-4 rounded border-slate-300 text-red-600 focus:ring-red-500"
                        />
                        <span className="font-mono text-[11px] font-bold text-slate-400">
                          {t.form_code}
                        </span>
                        <span className="truncate text-sm text-slate-700">{t.compliance_name}</span>
                      </label>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}

          {CORE_KEYS.has(field.field_key) && mode !== "one" && (
            <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
              <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              This is a core field. Removing it from many forms can affect expiry status,
              alerts or certificate uploads on those sub-categories.
            </p>
          )}
        </div>

        {/* footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className={`${focusRing} rounded-xl px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 disabled:opacity-60`}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={confirm}
            disabled={!canConfirm}
            className={`${focusRing} inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50`}
          >
            {busy ? (
              <Loader2 size={16} className="animate-spin" aria-hidden="true" />
            ) : (
              <Trash2 size={16} aria-hidden="true" />
            )}
            Delete from {targetCount} form{targetCount === 1 ? "" : "s"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ComplianceFieldStudio;
