import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import complianceApi from "../api";

const slugify = (s) => (s || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
// field_key must be globally unique — suffix with a slice of the new template id.
const uniqueKey = (label, templateId, i) => {
  const base = slugify(label) || `field_${i + 1}`;
  const suffix = (templateId || "").replace(/-/g, "").slice(0, 6).toLowerCase();
  return `${base}_${suffix}${i}`;
};

// Creates a new sub-category compliance (definition) AND its custom form fields
// in one go — the "Add Compliance" form-builder flow.
export const useComplianceBuilder = () => {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async ({ template, fields = [] }) => {
      const created = await complianceApi.createTemplate(template);
      const templateId = created?.data?._id;
      let count = 0;
      for (let i = 0; i < fields.length; i++) {
        const f = fields[i];
        await complianceApi.createField({
          label: f.label,
          field_key: uniqueKey(f.label, templateId, i),
          field_type: f.field_type,
          options: f.options && f.options.length ? f.options : undefined,
          placeholder: f.placeholder || undefined,
          is_required: !!f.is_required,
          is_important: !!f.is_important,
          template_id: templateId,
          sort_order: i + 1,
        });
        count += 1;
      }
      return { templateId, count };
    },
    onSuccess: ({ count }) => {
      for (const key of [
        "compliance-categories-counts", "compliance-templates", "compliance-all-templates",
        "compliance-fields", "compliance-form-config", "compliance-plants-summary",
      ]) {
        qc.invalidateQueries({ queryKey: [key] });
      }
      toast.success(`Compliance created${count ? ` with ${count} custom field${count > 1 ? "s" : ""}` : ""}`);
    },
    onError: (e) => toast.error(e?.response?.data?.message || "Failed to create compliance"),
  });
};
