import { Op } from "sequelize";
import { ComplianceModel, ComplianceCategoryModel } from "../models/index.js";
import { alertDaysMapForTemplates } from "./complianceField.service.js";
import { deriveComplianceStatus } from "./compliance.service.js";
import { DEFAULT_LEAD_DAYS, COMPLIANCE_STATUS } from "../compliance.constants.js";

// Host pieces we reuse: the notifications table + the socket the header bell
// already listens to, and the users table to resolve each plant's head.
import { NotificationModal } from "../../models/notification.modal.js";
import { UserModel } from "../../models/user.modal.js";
import { PlantModel } from "../../models/plant.modal.js";
import { sendNotification } from "../../socket/notification.socket.js";
import { logger } from "../../utils/logger.js";

const NOTIFICATION_TYPE = "compliance_expiry";

/**
 * Heads of a plant = users attached to that plant who are a HOD or a plant admin.
 * Terminated users are skipped.
 */
export const plantHeadsForPlant = async (plantId) => {
    if (!plantId) return [];
    return UserModel.findAll({
        where: {
            employee_plant: plantId,
            terminate: false,
            [Op.or]: [{ is_hod: true }, { is_plant_admin: true }],
        },
        attributes: ["_id", "full_name", "email"],
    });
};

const daysWord = (n) => (Math.abs(n) === 1 ? "day" : "days");

const buildMessage = (record, plantName, days) => {
    const name = record.compliance_name || "Compliance";
    const form = record.form_code ? `[${record.form_code}] ` : "";
    if (days < 0) {
        return {
            title: `Certificate expired — ${name}`,
            description: `${form}${name} at ${plantName || "your plant"} expired ${Math.abs(days)} ${daysWord(days)} ago (${record.expiry_date}). Please renew it.`,
        };
    }
    return {
        title: `Certificate expiring in ${days} ${daysWord(days)} — ${name}`,
        description: `${form}${name} at ${plantName || "your plant"} expires on ${record.expiry_date}. Please renew it before the due date.`,
    };
};

/**
 * Scan filled compliance records and alert the plant head about anything inside
 * its sub-category's alert window (default 30 days) or already overdue.
 *
 * Fires once per expiry cycle: `alert_sent_for` stores the expiry we alerted on,
 * so renewing the certificate (new expiry) re-arms the alert automatically.
 * Returns a summary so callers/endpoints can report what happened.
 */
export const scanAndNotifyExpiring = async ({ force = false } = {}) => {
    const records = await ComplianceModel.findAll({
        where: {
            is_template: false,
            expiry_date: { [Op.ne]: null },
            plant_id: { [Op.ne]: null },
        },
        include: [{ model: ComplianceCategoryModel, as: "category", attributes: ["name", "code"], required: false }],
    });

    const leadMap = await alertDaysMapForTemplates();
    const plants = await PlantModel.findAll({ attributes: ["_id", "plant_name"] });
    const plantName = new Map(plants.map((p) => [p._id, p.plant_name]));
    const headsCache = new Map();

    let scanned = 0;
    let due = 0;
    let notified = 0;
    let skippedNoHead = 0;

    for (const rec of records) {
        scanned += 1;
        const lead = leadMap.get(rec.template_id) ?? DEFAULT_LEAD_DAYS;
        const { status, days_to_expiry } = deriveComplianceStatus(rec.expiry_date, lead);
        if (status !== COMPLIANCE_STATUS.DUE_SOON && status !== COMPLIANCE_STATUS.OVERDUE) continue;
        due += 1;

        // already alerted for this expiry cycle?
        if (!force && rec.alert_sent_for && String(rec.alert_sent_for) === String(rec.expiry_date)) continue;

        if (!headsCache.has(rec.plant_id)) headsCache.set(rec.plant_id, await plantHeadsForPlant(rec.plant_id));
        const heads = headsCache.get(rec.plant_id);
        if (!heads.length) { skippedNoHead += 1; continue; }

        const { title, description } = buildMessage(rec, plantName.get(rec.plant_id), days_to_expiry);

        for (const head of heads) {
            const row = await NotificationModal.create({
                title,
                description,
                reciverId: head._id,
                senderId: null,
                status: "send",
                type: NOTIFICATION_TYPE,
                template_id: rec.template_id || null,
                template_name: rec.compliance_name || null,
                assembly: null,
                process_id: null,
                checkList: null,
            });
            // Real-time: the header bell listens for this and refetches.
            try { sendNotification(row); } catch { /* socket not ready — row still persisted */ }
            notified += 1;
        }

        await rec.update({ alert_sent_for: rec.expiry_date });
    }

    const summary = { scanned, due, notified, skippedNoHead };
    if (notified || skippedNoHead) {
        logger.info(`compliance expiry scan: ${JSON.stringify(summary)}`);
    }
    return summary;
};

/**
 * Alert immediately for ONE record if it is already inside its alert window —
 * used right after a plant user saves/renews a certificate so the head is told
 * in real time rather than waiting for the next sweep.
 */
export const notifyIfExpiringSoon = async (recordId) => {
    const rec = await ComplianceModel.findByPk(recordId);
    if (!rec || rec.is_template || !rec.expiry_date || !rec.plant_id) return null;

    const leadMap = await alertDaysMapForTemplates();
    const lead = leadMap.get(rec.template_id) ?? DEFAULT_LEAD_DAYS;
    const { status, days_to_expiry } = deriveComplianceStatus(rec.expiry_date, lead);
    if (status !== COMPLIANCE_STATUS.DUE_SOON && status !== COMPLIANCE_STATUS.OVERDUE) return null;
    if (rec.alert_sent_for && String(rec.alert_sent_for) === String(rec.expiry_date)) return null;

    const heads = await plantHeadsForPlant(rec.plant_id);
    if (!heads.length) return null;

    const plant = await PlantModel.findByPk(rec.plant_id);
    const { title, description } = buildMessage(rec, plant?.plant_name, days_to_expiry);

    for (const head of heads) {
        const row = await NotificationModal.create({
            title,
            description,
            reciverId: head._id,
            senderId: null,
            status: "send",
            type: NOTIFICATION_TYPE,
            template_id: rec.template_id || null,
            template_name: rec.compliance_name || null,
            assembly: null,
            process_id: null,
            checkList: null,
        });
        try { sendNotification(row); } catch { /* ignore */ }
    }
    await rec.update({ alert_sent_for: rec.expiry_date });
    return { notified: heads.length };
};

/**
 * Background sweep. Runs shortly after boot and then every 8 hours so a
 * certificate that crosses into its alert window still notifies, without
 * re-checking needlessly (expiry only moves once a day).
 */
let alertTimer = null;
export const startComplianceAlertWorker = ({ intervalMinutes = 8 * 60, startupDelayMs = 20000 } = {}) => {
    if (alertTimer) return;
    const run = async () => {
        try {
            await scanAndNotifyExpiring();
        } catch (e) {
            logger.error(`compliance expiry scan failed: ${e?.message || e}`);
        }
    };
    setTimeout(run, startupDelayMs); // let the DB/socket settle first
    alertTimer = setInterval(run, intervalMinutes * 60 * 1000);
    logger.info(`Compliance expiry alert worker started (every ${intervalMinutes / 60}h).`);
};
