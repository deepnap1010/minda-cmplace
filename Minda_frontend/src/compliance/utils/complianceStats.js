import { COMPLIANCE_STATUS } from "../constants";

/** Single-pass tallies for one compliance group. */
export const summarizeGroup = (items = []) => {
  const total = items.length;
  let compliant = 0;
  let dueSoon = 0;
  let overdue = 0;
  let filled = 0;

  for (const item of items) {
    if (item.filled) filled++;
    if (item.status === COMPLIANCE_STATUS.COMPLIANT) compliant++;
    else if (item.status === COMPLIANCE_STATUS.DUE_SOON) dueSoon++;
    else if (item.status === COMPLIANCE_STATUS.OVERDUE) overdue++;
  }

  const pending = total - filled;
  const pct = total > 0 ? Math.round((filled / total) * 100) : 0;

  return { total, compliant, dueSoon, overdue, filled, pending, pct };
};

const groupUrgencyScore = (group) => {
  const s = summarizeGroup(group.items);
  if (s.overdue > 0) return 0;
  if (s.dueSoon > 0) return 1;
  if (s.pct < 100) return 2;
  return 3;
};

/** Overdue first, then due soon, then incomplete, then complete; tie-break by code. */
export const compareGroupsByUrgency = (a, b) => {
  const urgDiff = groupUrgencyScore(a) - groupUrgencyScore(b);
  if (urgDiff !== 0) return urgDiff;
  return (a.code || "").localeCompare(b.code || "");
};

/** Group assigned items by category, compute page stats, and build a template lookup map. */
export const derivePlantComplianceData = (assigned = []) => {
  const groupMap = {};
  const tallies = { total: 0, filled: 0, overdue: 0, dueSoon: 0, compliant: 0 };
  const assignedByTemplateId = new Map();

  for (const item of assigned) {
    assignedByTemplateId.set(item.template_id, item);
    tallies.total++;
    if (item.filled) tallies.filled++;
    if (item.status === COMPLIANCE_STATUS.OVERDUE) tallies.overdue++;
    else if (item.status === COMPLIANCE_STATUS.DUE_SOON) tallies.dueSoon++;
    else if (item.status === COMPLIANCE_STATUS.COMPLIANT) tallies.compliant++;

    const key = item.category_code || item.category_name || "—";
    (groupMap[key] ||= {
      name: item.category_name,
      code: item.category_code,
      items: [],
    }).items.push(item);
  }

  const groupList = Object.values(groupMap).sort(compareGroupsByUrgency);

  return {
    groupList,
    stats: {
      ...tallies,
      healthPct: tallies.total > 0 ? Math.round((tallies.filled / tallies.total) * 100) : 0,
    },
    assignedByTemplateId,
  };
};

/** Filter groups by status and/or search query. */
export const filterGroups = (groupList, { statusFilter, search = "" }) => {
  const q = search.trim().toLowerCase();
  return groupList.filter((group) => {
    if (statusFilter) {
      const hasStatus = group.items.some((i) => i.status === statusFilter);
      if (!hasStatus) return false;
    }
    if (!q) return true;
    const hay = `${group.name || ""} ${group.code || ""}`.toLowerCase();
    return hay.includes(q);
  });
};

export const isPlantComplianceLoading = (mine, my, assignedQuery, nearQuery) =>
  mine ? my.isLoading : assignedQuery.isLoading || nearQuery.isLoading;

export const isPlantComplianceError = (mine, my, assignedQuery, nearQuery) =>
  mine ? my.isError : assignedQuery.isError || nearQuery.isError;

export const refetchPlantCompliance = (mine, my, assignedQuery, nearQuery) => {
  if (mine) my.refetch();
  else {
    assignedQuery.refetch();
    nearQuery.refetch();
  }
};
