import * as Yup from "yup";

// The form is admin-configurable, so server-side we only enforce the one field
// the whole module relies on (compliance_name). Per-field "required" rules are
// enforced in the UI from each field's definition. Yup allows unknown keys by
// default, so custom fields pass straight through.
export const complianceValidationSchema = Yup.object().shape({
    compliance_name: Yup.string().required("Compliance name is required").trim(),
});

export const complianceCategoryValidationSchema = Yup.object().shape({
    name: Yup.string().required("Category name is required").trim(),
    code: Yup.string().trim().nullable(),
    description: Yup.string().trim().nullable(),
    sort_order: Yup.number().nullable(),
});
