'use strict';

/** @type {import('sequelize-cli').Migration} */
// Idempotent: the module also ships a scoped setup (src/compliance/setup.js) that
// can create these tables via Sequelize sync. Guarding on existence means running
// `db:migrate` after that script (or twice) never errors with "already exists".
module.exports = {
  async up(queryInterface, Sequelize) {
    const tableExists = async (name) => {
      const [rows] = await queryInterface.sequelize.query(
        `SELECT 1 AS present FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = '${name}'`
      );
      return rows.length > 0;
    };
    const columnExists = async (table, col) => {
      const [rows] = await queryInterface.sequelize.query(
        `SELECT 1 AS present FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = '${table}' AND COLUMN_NAME = '${col}'`
      );
      return rows.length > 0;
    };
    const ts = {
      createdAt: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('GETDATE()') },
      updatedAt: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('GETDATE()') },
    };

    if (!(await tableExists('compliance_categories'))) {
      await queryInterface.createTable('compliance_categories', {
        _id: { type: Sequelize.UUID, defaultValue: Sequelize.literal('NEWID()'), primaryKey: true },
        code: { type: Sequelize.STRING(10), allowNull: true },
        name: { type: Sequelize.STRING(255), allowNull: false, unique: true },
        description: { type: Sequelize.TEXT, allowNull: true },
        sort_order: { type: Sequelize.INTEGER, allowNull: true, defaultValue: 0 },
        ...ts,
      });
    }

    if (!(await tableExists('compliances'))) {
      await queryInterface.createTable('compliances', {
        _id: { type: Sequelize.UUID, defaultValue: Sequelize.literal('NEWID()'), primaryKey: true },
        serial_no: { type: Sequelize.STRING(50), allowNull: true },
        compliance_name: { type: Sequelize.STRING(500), allowNull: false },
        category_id: { type: Sequelize.UUID, allowNull: true },
        category_code: { type: Sequelize.STRING(10), allowNull: true },
        sub_category: { type: Sequelize.STRING(255), allowNull: true },
        frequency: { type: Sequelize.STRING(100), allowNull: true },
        checklist: { type: Sequelize.TEXT, allowNull: true },
        authority: { type: Sequelize.STRING(500), allowNull: true },
        issue_date: { type: Sequelize.DATEONLY, allowNull: true },
        expiry_date: { type: Sequelize.DATEONLY, allowNull: true },
        reprocess_timeline: { type: Sequelize.STRING(255), allowNull: true },
        responsible_person: { type: Sequelize.STRING(255), allowNull: true },
        department: { type: Sequelize.STRING(255), allowNull: true },
        designation: { type: Sequelize.STRING(255), allowNull: true },
        certificate_doc: { type: Sequelize.STRING(1000), allowNull: true },
        remark: { type: Sequelize.TEXT, allowNull: true },
        custom_data: { type: Sequelize.TEXT, allowNull: true },
        is_template: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
        template_id: { type: Sequelize.UUID, allowNull: true },
        company_id: { type: Sequelize.UUID, allowNull: true },
        plant_id: { type: Sequelize.UUID, allowNull: true },
        ...ts,
      });
      await queryInterface.addIndex('compliances', ['category_id']);
      await queryInterface.addIndex('compliances', ['company_id']);
      await queryInterface.addIndex('compliances', ['plant_id']);
      await queryInterface.addIndex('compliances', ['expiry_date']);
      await queryInterface.addIndex('compliances', ['is_template']);
      await queryInterface.addIndex('compliances', ['template_id']);
    } else {
      if (!(await columnExists('compliances', 'custom_data')))
        await queryInterface.addColumn('compliances', 'custom_data', { type: Sequelize.TEXT, allowNull: true });
      if (!(await columnExists('compliances', 'is_template')))
        await queryInterface.addColumn('compliances', 'is_template', { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false });
      if (!(await columnExists('compliances', 'template_id')))
        await queryInterface.addColumn('compliances', 'template_id', { type: Sequelize.UUID, allowNull: true });
    }

    if (!(await tableExists('compliance_fields'))) {
      await queryInterface.createTable('compliance_fields', {
        _id: { type: Sequelize.UUID, defaultValue: Sequelize.literal('NEWID()'), primaryKey: true },
        field_key: { type: Sequelize.STRING(100), allowNull: false, unique: true },
        label: { type: Sequelize.STRING(255), allowNull: false },
        field_type: { type: Sequelize.STRING(30), allowNull: false, defaultValue: 'text' },
        options: { type: Sequelize.TEXT, allowNull: true },
        is_required: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
        is_important: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
        is_system: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
        active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
        placeholder: { type: Sequelize.STRING(255), allowNull: true },
        help_text: { type: Sequelize.STRING(500), allowNull: true },
        default_value: { type: Sequelize.STRING(500), allowNull: true },
        sort_order: { type: Sequelize.INTEGER, allowNull: true, defaultValue: 0 },
        category_id: { type: Sequelize.UUID, allowNull: true },
        template_id: { type: Sequelize.UUID, allowNull: true },
        ...ts,
      });
      await queryInterface.addIndex('compliance_fields', ['category_id']);
      await queryInterface.addIndex('compliance_fields', ['template_id']);
    } else if (!(await columnExists('compliance_fields', 'template_id'))) {
      await queryInterface.addColumn('compliance_fields', 'template_id', { type: Sequelize.UUID, allowNull: true });
    }

    if (!(await tableExists('compliance_plant_requirements'))) {
      await queryInterface.createTable('compliance_plant_requirements', {
        _id: { type: Sequelize.UUID, defaultValue: Sequelize.literal('NEWID()'), primaryKey: true },
        plant_id: { type: Sequelize.UUID, allowNull: false },
        category_id: { type: Sequelize.UUID, allowNull: false },
        is_required: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
        note: { type: Sequelize.STRING(500), allowNull: true },
        ...ts,
      });
      await queryInterface.addIndex('compliance_plant_requirements', ['plant_id']);
      await queryInterface.addIndex('compliance_plant_requirements', ['category_id']);
    }
  },

  async down(queryInterface) {
    await queryInterface.dropTable('compliance_plant_requirements');
    await queryInterface.dropTable('compliance_fields');
    await queryInterface.dropTable('compliances');
    await queryInterface.dropTable('compliance_categories');
  },
};
