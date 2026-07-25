import { Sequelize, DataTypes } from 'sequelize'
import { sequelize } from '../../sequelize.js'

// One shift-start machine-validation submission by an operator. The `items`
// column stores the full checklist as filled (label + answer), so the Excel
// export is self-contained (no need to re-derive definitions).
export const CngChecklistModel = sequelize.define(
  'CngChecklist',
  {
    _id: { type: DataTypes.UUID, defaultValue: Sequelize.literal('NEWID()'), primaryKey: true },
    user_id: { type: DataTypes.UUID, allowNull: true }, // the operator
    user_name: { type: DataTypes.STRING(255), allowNull: true },
    user_code: { type: DataTypes.STRING(50), allowNull: true }, // employee code
    stage_no: { type: DataTypes.INTEGER, allowNull: true },
    stage_name: { type: DataTypes.STRING(100), allowNull: true },
    shift: { type: DataTypes.STRING(10), allowNull: true },
    plant_id: { type: DataTypes.UUID, allowNull: true },
    passed: { type: DataTypes.BOOLEAN, allowNull: true }, // all bool true + numbers in range
    // [{ label, type:'bool'|'number', answer?:bool, value?:number, unit?, min?, max?, ok:bool }]
    items: {
      type: DataTypes.TEXT,
      allowNull: true,
      get() {
        const v = this.getDataValue('items')
        try {
          return v ? JSON.parse(v) : []
        } catch {
          return []
        }
      },
      set(value) {
        this.setDataValue('items', JSON.stringify(value || []))
      },
    },
    submitted_at: { type: DataTypes.DATE, allowNull: true },
  },
  {
    tableName: 'cng_checklist',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    indexes: [{ fields: ['user_id'] }, { fields: ['stage_no'] }, { fields: ['submitted_at'] }],
  },
)
