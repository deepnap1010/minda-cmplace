import { DataTypes, Sequelize } from "sequelize";
import { sequelize } from "../../sequelize.js";

// A single filled compliance record. Well-known columns keep status/dashboard/
// calendar working; admin-defined CUSTOM fields live in custom_data (JSON string).
// `status` is derived from expiry_date on read, never stored.
export const ComplianceModel = sequelize.define(
    "Compliance",
    {
        _id: { type: DataTypes.UUID, defaultValue: Sequelize.literal("NEWID()"), primaryKey: true },
        serial_no: { type: DataTypes.STRING(50), allowNull: true },
        compliance_name: { type: DataTypes.STRING(500), allowNull: false },

        category_id: { type: DataTypes.UUID, allowNull: true },
        category_code: { type: DataTypes.STRING(10), allowNull: true },

        // Stable per-sub-category form id, e.g. "A1", "A2", "B1" — assigned when a
        // template is created and reused everywhere the form is referenced.
        form_code: { type: DataTypes.STRING(20), allowNull: true },

        sub_category: { type: DataTypes.STRING(255), allowNull: true },
        frequency: { type: DataTypes.STRING(100), allowNull: true },
        checklist: { type: DataTypes.TEXT, allowNull: true },
        authority: { type: DataTypes.STRING(500), allowNull: true },

        issue_date: { type: DataTypes.DATEONLY, allowNull: true },
        expiry_date: { type: DataTypes.DATEONLY, allowNull: true },

        // The expiry_date we last alerted the plant head about. Lets the scanner
        // fire exactly once per expiry cycle — renewing (new expiry) re-arms it.
        alert_sent_for: { type: DataTypes.DATEONLY, allowNull: true },
        reprocess_timeline: { type: DataTypes.STRING(255), allowNull: true },

        responsible_person: { type: DataTypes.STRING(255), allowNull: true },
        department: { type: DataTypes.STRING(255), allowNull: true },
        designation: { type: DataTypes.STRING(255), allowNull: true },

        // Stores a JSON array of file URLs (multiple certificates/documents).
        // Legacy rows may hold a single plain URL string — readers normalise both.
        certificate_doc: { type: DataTypes.TEXT, allowNull: true },
        remark: { type: DataTypes.TEXT, allowNull: true },

        // Admin-defined custom field values, keyed by field_key. NVARCHAR(MAX).
        custom_data: { type: DataTypes.TEXT, allowNull: true },

        // Dual-purpose table:
        //   is_template = true  -> a reusable sub-category DEFINITION in the catalog
        //                          (plant_id null; the 8 categories' items).
        //   is_template = false -> a per-plant filled RECORD, template_id -> its definition.
        is_template: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        template_id: { type: DataTypes.UUID, allowNull: true },

        company_id: { type: DataTypes.UUID, allowNull: true },
        plant_id: { type: DataTypes.UUID, allowNull: true },
    },
    {
        tableName: "compliances",
        timestamps: true,
        indexes: [
            { fields: ["category_id"] },
            { fields: ["company_id"] },
            { fields: ["plant_id"] },
            { fields: ["expiry_date"] },
            { fields: ["is_template"] },
            { fields: ["template_id"] },
        ],
    }
);

ComplianceModel.prototype.toJSON = function () {
    return this.get({ plain: true });
};
