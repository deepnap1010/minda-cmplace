import * as Yup from "yup";

// The form is admin-configurable, so server-side we stay lenient. A per-plant
// RECORD is filled from a sub-category (template_id) and inherits its name/
// category server-side, so the fill form no longer sends compliance_name — it's
// shown as a heading. Therefore compliance_name is only required when there is
// no template_id to inherit it from. Yup allows unknown keys by default, so
// custom fields pass straight through.
export const complianceValidationSchema = Yup.object().shape({
    template_id: Yup.string().trim().nullable(),
    compliance_name: Yup.string()
        .trim()
        .when("template_id", {
            is: (val) => !val,
            then: (schema) => schema.required("Compliance name is required"),
            otherwise: (schema) => schema.nullable(),
        }),
});

export const complianceCategoryValidationSchema = Yup.object().shape({
    name: Yup.string().required("Category name is required").trim(),
    code: Yup.string().trim().nullable(),
    description: Yup.string().trim().nullable(),
    sort_order: Yup.number().nullable(),
});
