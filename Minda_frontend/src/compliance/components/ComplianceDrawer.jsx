import { X } from "lucide-react";
import DynamicComplianceForm from "./DynamicComplianceForm";
import { useComplianceRegister } from "../hooks/useComplianceRegister";
import { useComplianceFormConfig } from "../hooks/useComplianceFormConfig";

// Fill or edit ONE compliance for ONE plant. Driven by context from the plant
// page: `plantId` + either `templateId` (new fill) or `record` (edit existing).
const ComplianceDrawer = ({ open, onClose, plantId, templateId = null, record = null, title }) => {
  const isEdit = !!record;
  const effectiveTemplateId = templateId || record?.template_id || null;
  const { create, update } = useComplianceRegister({}, { enableList: false, enableStats: false });

  const { data: config, isLoading } = useComplianceFormConfig(
    { plant_id: plantId, template_id: effectiveTemplateId, category_id: record?.category_id },
    open && !!plantId
  );

  if (!open) return null;

  const fields = config?.fields ?? [];
  const categories = config?.categories ?? [];
  // Edit → the saved record; New fill → the definition's prefill values.
  const initialValues = isEdit ? record : config?.prefill || {};

  const handleSubmit = (formData) => {
    const done = () => onClose();
    if (isEdit) update.mutate({ id: record._id, formData }, { onSuccess: done });
    else create.mutate(formData, { onSuccess: done });
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex justify-end">
      <div className="bg-white h-full w-[480px] max-w-full shadow-lg p-6 animate-slideLeft overflow-y-auto">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-semibold">
            {title || (isEdit ? "Update compliance" : "Fill compliance")}
          </h2>
          <button className="cursor-pointer" onClick={onClose}>
            <X size={22} className="text-gray-500 hover:text-black" />
          </button>
        </div>

        {config?.template?.compliance_name && (
          <div className="mb-4 text-sm text-gray-500">
            {config.template.category_code ? `${config.template.category_code} · ` : ""}
            <span className="font-medium text-gray-800">{config.template.compliance_name}</span>
          </div>
        )}

        {isLoading ? (
          <p className="text-gray-500 text-sm">Loading form…</p>
        ) : (
          <DynamicComplianceForm
            key={`${record?._id || effectiveTemplateId || "new"}-${plantId}`}
            fields={fields}
            categories={categories}
            initialValues={initialValues}
            existingRecord={isEdit ? record : null}
            hiddenValues={{ plant_id: plantId, template_id: effectiveTemplateId }}
            submitting={create.isPending || update.isPending}
            submitLabel={isEdit ? "Update compliance" : "Save compliance"}
            onSubmit={handleSubmit}
          />
        )}
      </div>
    </div>
  );
};

export default ComplianceDrawer;
