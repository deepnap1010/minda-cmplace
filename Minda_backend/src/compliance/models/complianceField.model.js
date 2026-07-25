import { DataTypes, Sequelize } from "sequelize";
import { sequelize } from "../../sequelize.js";

// The FORM-BUILDER definition. Each row is one input the admin has configured to
// appear on the compliance form. `options` holds the dropdown choices for
// select/multiselect types (stored as a JSON string — parsed in the service).
export const ComplianceFieldModel = sequelize.define(
    "ComplianceField",
    {
        _id: { type: DataTypes.UUID, defaultValue: Sequelize.literal("NEWID()"), primaryKey: true },

        // Machine key. Drives where the value is stored (system column vs custom_data).
        // NOT globally unique — each sub-category owns an independent copy of its
        // fields, so the same key (e.g. "expiry_date") repeats once per template.
        field_key: { type: DataTypes.STRING(100), allowNull: false },
        label: { type: DataTypes.STRING(255), allowNull: false },
        field_type: { type: DataTypes.STRING(30), allowNull: false, defaultValue: "text" },

        // JSON array of { label, value } for select/multiselect. NVARCHAR(MAX).
        options: { type: DataTypes.TEXT, allowNull: true },

        // Type-specific settings as a JSON string. For `file` fields:
        //   { accept: ["pdf","jpg","jpeg","png"], max_size_mb: 10 }
        config: { type: DataTypes.TEXT, allowNull: true },

        is_required: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        is_important: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        // System fields can be edited/reordered but not deleted (app relies on them).
        is_system: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },

        placeholder: { type: DataTypes.STRING(255), allowNull: true },
        help_text: { type: DataTypes.STRING(500), allowNull: true },
        default_value: { type: DataTypes.STRING(500), allowNull: true },
        sort_order: { type: DataTypes.INTEGER, allowNull: true, defaultValue: 0 },

        // Field scope (most specific wins on the form):
        //   both null            -> global (every compliance form)
        //   category_id set      -> only compliances in that category
        //   template_id set      -> only that one sub-category compliance
        category_id: { type: DataTypes.UUID, allowNull: true },
        template_id: { type: DataTypes.UUID, allowNull: true },
    },
    {
        tableName: "compliance_fields",
        timestamps: true,
        indexes: [{ fields: ["field_key"] }, { fields: ["category_id"] }, { fields: ["template_id"] }],
    }
);

ComplianceFieldModel.prototype.toJSON = function () {
    return this.get({ plain: true });
};
