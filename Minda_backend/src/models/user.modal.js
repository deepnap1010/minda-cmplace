import bcrypt from "bcrypt"
import { DataTypes, Sequelize } from "sequelize";
import { sequelize } from "../sequelize.js";

export const UserModel = sequelize.define(
    "User",
    {
        _id: {
            type: DataTypes.UUID,
            defaultValue: Sequelize.literal("NEWID()"),
            primaryKey: true,
        },
        full_name: { type: DataTypes.STRING(255), allowNull: true },
        email: { type: DataTypes.STRING(255), allowNull: false, unique: true },
        password: { type: DataTypes.STRING(255), allowNull: false },
        desigination: { type: DataTypes.STRING(255), allowNull: true },
        user_id: { type: DataTypes.STRING(50), allowNull: true, unique: true },
        employee_plant: { type: DataTypes.UUID, allowNull: true },
        employee_company: { type: DataTypes.UUID, allowNull: true },
        role: { type: DataTypes.UUID, allowNull: true },
        terminate: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        in_bin: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        binned_at: { type: DataTypes.DATE, allowNull: true },
        binned_by: { type: DataTypes.STRING(255), allowNull: true },
        refresh_token: { type: DataTypes.TEXT, allowNull: true },
        is_admin: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        // Plant-scoped admin: manages ONLY their own plant (employee_plant) — can
        // create/list/edit operators for that plant, but cannot touch other plants
        // or create admins. Ranks below the global super admin (is_admin).
        is_plant_admin: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        department_id:{type:DataTypes.UUID,allowNull:true},
        is_hod:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},
        hod_id:{type:DataTypes.UUID,allowNull:true},
        additional_plants:{type:DataTypes.TEXT,allowNull:true,
            get(){
                const v = this.getDataValue("additional_plants");
                try { return v ? JSON.parse(v) : []; } catch { return []; }
            },
            set(value){
                this.setDataValue("additional_plants", JSON.stringify(value || []));
            }
        },
        // Assigned shift — the NAME of one of the plant's custom shifts
        // (plant.shifts[].name). Set only when the employee's plant runs shifts.
        shift: { type: DataTypes.STRING(50), allowNull: true },
        // Last time a CNG operator completed the shift-start machine-validation
        // checklist. If it's before their current shift began, the checklist is
        // required again before they can work (the "first login of the shift").
        cng_last_check_at: { type: DataTypes.DATE, allowNull: true },
    },
    {
        tableName: "users",
        timestamps: true,
        indexes: [
            { fields: ["email"] },
            { fields: ["user_id"] },
            { fields: ["employee_plant"] },
            { fields: ["employee_company"] },
            { fields: ["role"] },
            { fields: ["hod_id"] },
        ],
        hooks: {
            beforeCreate: async (user) => {
                if (user.password) {
                    user.password = await bcrypt.hash(user.password, 10);
                }
                if (user.email) {
                    user.email = user.email.toLowerCase();
                }
            },
            beforeUpdate: async (user) => {
                if (user.changed("password")) {
                    user.password = await bcrypt.hash(user.password, 10);
                }
                if (user.changed("email") && user.email) {
                    user.email = user.email.toLowerCase();
                }
            },
        },
    }
);

UserModel.prototype.toJSON = function () {
    return this.get({ plain: true });
};