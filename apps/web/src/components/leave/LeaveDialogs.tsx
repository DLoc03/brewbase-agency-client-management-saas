"use client";

/**
 * Lat 4 (BI-104) dialogs: leave/make-up record, holiday, and the
 * 7-weekday work-schedule editor. Blank hours on leave/holiday
 * means the full scheduled day; make-up work requires explicit
 * hours. Dropdowns use the shared portal Select.
 */
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@/components/shell/Icon";
import { Select } from "@/components/ui/Select";
import {
  createHoliday,
  createLeaveRecord,
  saveAgencySchedule,
  saveMemberSchedule,
  updateHoliday,
  updateLeaveRecord,
} from "@/lib/leave/api";
import {
  LEAVE_TYPES,
  type Holiday,
  type LeaveRecord,
  type LeaveType,
  type ScheduleMember,
  type WeekdayMinutes,
} from "@/lib/leave/types";
import { formatMinutes } from "@/lib/time/api";

const inputClass =
  "w-full min-w-0 rounded-lg border border-border bg-white px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30";
const labelClass = "mb-1 block text-sm font-medium";

function today(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function DialogShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const t = useTranslations("Time.leave");
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="scrollbar-thin relative max-h-[calc(100dvh-2rem)] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-soft-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-base font-semibold">{title}</h2>
          <button
            type="button"
            aria-label={t("actions.close")}
            onClick={onClose}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent"
          >
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function DialogFooter({
  error,
  saving,
  onClose,
  onSave,
}: {
  error: string | null;
  saving: boolean;
  onClose: () => void;
  onSave: () => void;
}) {
  const t = useTranslations("Time.leave");
  return (
    <>
      {error ? (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      ) : null}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium"
        >
          {t("actions.close")}
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={onSave}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60"
        >
          {t("actions.save")}
        </button>
      </div>
    </>
  );
}

export function LeaveRecordDialog({
  record,
  members,
  canManage,
  ownMembershipId,
  onClose,
  onSaved,
}: {
  record: LeaveRecord | null;
  members: ScheduleMember[];
  canManage: boolean;
  ownMembershipId: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("Time.leave");
  const [membershipId, setMembershipId] = useState(
    String(record?.membership_id ?? ownMembershipId),
  );
  const [type, setType] = useState<LeaveType>(record?.type ?? "annual_leave");
  const [startsOn, setStartsOn] = useState(record?.starts_on ?? today());
  const [endsOn, setEndsOn] = useState(record?.ends_on ?? today());
  const [hours, setHours] = useState(
    record?.minutes_per_day != null ? String(record.minutes_per_day / 60) : "",
  );
  const [notes, setNotes] = useState(record?.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (endsOn < startsOn) return setError(t("errors.dateRange"));
    const parsed = hours.trim() === "" ? null : Number(hours);
    if (type === "makeup_work" && (parsed === null || parsed <= 0)) {
      return setError(t("errors.makeupHoursRequired"));
    }
    if (parsed !== null && (!Number.isFinite(parsed) || parsed <= 0 || parsed > 24)) {
      return setError(t("errors.hoursInvalid"));
    }
    setSaving(true);
    setError(null);
    try {
      const input = {
        type,
        starts_on: startsOn,
        ends_on: endsOn,
        minutes_per_day: parsed === null ? null : Math.round(parsed * 60),
        notes: notes.trim() || null,
      };
      if (record) {
        await updateLeaveRecord(record.id, input);
      } else {
        await createLeaveRecord({
          ...input,
          ...(canManage ? { membership_id: Number(membershipId) } : {}),
        });
      }
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("errors.saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <DialogShell title={t("records.dialogTitle")} onClose={onClose}>
      <div className="space-y-3">
        {canManage && !record ? (
          <div>
            <label htmlFor="leave-member" className={labelClass}>
              {t("records.member")}
            </label>
            <Select
              id="leave-member"
              value={membershipId}
              onValueChange={setMembershipId}
              ariaLabel={t("records.member")}
              options={members.map((m) => ({
                value: String(m.membership_id),
                label: m.name,
              }))}
            />
          </div>
        ) : null}
        <div>
          <label htmlFor="leave-type" className={labelClass}>
            {t("records.type")}
          </label>
          <Select
            id="leave-type"
            value={type}
            onValueChange={(v) => setType(v as LeaveType)}
            ariaLabel={t("records.type")}
            options={LEAVE_TYPES.map((value) => ({
              value,
              label: t(`records.types.${value}`),
            }))}
          />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="leave-start" className={labelClass}>
              {t("records.startsOn")}
            </label>
            <input
              id="leave-start"
              type="date"
              value={startsOn}
              onChange={(e) => setStartsOn(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="leave-end" className={labelClass}>
              {t("records.endsOn")}
            </label>
            <input
              id="leave-end"
              type="date"
              value={endsOn}
              onChange={(e) => setEndsOn(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>
        <div>
          <label htmlFor="leave-hours" className={labelClass}>
            {t("records.hoursPerDay")}
          </label>
          <input
            id="leave-hours"
            type="number"
            min="0"
            max="24"
            step="0.5"
            value={hours}
            onChange={(e) => setHours(e.target.value)}
            placeholder={
              type === "makeup_work"
                ? t("records.makeupHoursPlaceholder")
                : t("records.hoursPlaceholder")
            }
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="leave-notes" className={labelClass}>
            {t("records.notes")}
          </label>
          <input
            id="leave-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t("records.notesPlaceholder")}
            className={inputClass}
          />
        </div>
        <p className="text-xs text-muted-foreground">{t("records.pendingNote")}</p>
      </div>
      <DialogFooter error={error} saving={saving} onClose={onClose} onSave={save} />
    </DialogShell>
  );
}

export function HolidayDialog({
  holiday,
  onClose,
  onSaved,
}: {
  holiday: Holiday | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("Time.leave");
  const [name, setName] = useState(holiday?.name ?? "");
  const [startsOn, setStartsOn] = useState(holiday?.starts_on ?? today());
  const [endsOn, setEndsOn] = useState(holiday?.ends_on ?? today());
  const [hours, setHours] = useState(
    holiday?.minutes_per_day != null ? String(holiday.minutes_per_day / 60) : "",
  );
  const [notes, setNotes] = useState(holiday?.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!name.trim()) return setError(t("errors.nameRequired"));
    if (endsOn < startsOn) return setError(t("errors.dateRange"));
    const parsed = hours.trim() === "" ? null : Number(hours);
    if (parsed !== null && (!Number.isFinite(parsed) || parsed <= 0 || parsed > 24)) {
      return setError(t("errors.hoursInvalid"));
    }
    setSaving(true);
    setError(null);
    try {
      const input = {
        name: name.trim(),
        starts_on: startsOn,
        ends_on: endsOn,
        minutes_per_day: parsed === null ? null : Math.round(parsed * 60),
        notes: notes.trim() || null,
      };
      if (holiday) await updateHoliday(holiday.id, input);
      else await createHoliday(input);
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("errors.saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <DialogShell title={t("holidays.dialogTitle")} onClose={onClose}>
      <div className="space-y-3">
        <div>
          <label htmlFor="holiday-name" className={labelClass}>
            {t("holidays.name")}
          </label>
          <input
            id="holiday-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("holidays.namePlaceholder")}
            className={inputClass}
          />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="holiday-start" className={labelClass}>
              {t("records.startsOn")}
            </label>
            <input
              id="holiday-start"
              type="date"
              value={startsOn}
              onChange={(e) => setStartsOn(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="holiday-end" className={labelClass}>
              {t("records.endsOn")}
            </label>
            <input
              id="holiday-end"
              type="date"
              value={endsOn}
              onChange={(e) => setEndsOn(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>
        <div>
          <label htmlFor="holiday-hours" className={labelClass}>
            {t("records.hoursPerDay")}
          </label>
          <input
            id="holiday-hours"
            type="number"
            min="0"
            max="24"
            step="0.5"
            value={hours}
            onChange={(e) => setHours(e.target.value)}
            placeholder={t("holidays.minutesPlaceholder")}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="holiday-notes" className={labelClass}>
            {t("records.notes")}
          </label>
          <input
            id="holiday-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t("records.notesPlaceholder")}
            className={inputClass}
          />
        </div>
      </div>
      <DialogFooter error={error} saving={saving} onClose={onClose} onSave={save} />
    </DialogShell>
  );
}

export function ScheduleDialog({
  target,
  initial,
  onClose,
  onSaved,
}: {
  /** "agency" or the member whose override is edited. */
  target: "agency" | ScheduleMember;
  initial: WeekdayMinutes | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("Time.leave");
  const [hours, setHours] = useState<Record<string, string>>(() => {
    const base: Record<string, string> = {};
    for (const day of ["1", "2", "3", "4", "5", "6", "7"]) {
      const minutes = initial?.[day] ?? (Number(day) <= 5 ? 480 : 0);
      base[day] = String(minutes / 60);
    }
    return base;
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const totalMinutes = Object.values(hours).reduce(
    (sum, value) => sum + (Number(value) || 0) * 60,
    0,
  );

  const save = async () => {
    const week: WeekdayMinutes = {};
    for (const day of ["1", "2", "3", "4", "5", "6", "7"]) {
      const value = Number(hours[day]);
      if (!Number.isFinite(value) || value < 0 || value > 24) {
        return setError(t("errors.weekdayInvalid"));
      }
      week[day] = Math.round(value * 60);
    }
    setSaving(true);
    setError(null);
    try {
      if (target === "agency") await saveAgencySchedule(week);
      else await saveMemberSchedule(target.membership_id, week);
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("errors.saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <DialogShell
      title={
        target === "agency"
          ? t("schedule.dialogTitleAgency")
          : t("schedule.dialogTitleMember", { name: target.name })
      }
      onClose={onClose}
    >
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">
          {t("schedule.hoursPerDay")} ·{" "}
          {t("schedule.totalPerWeek", { duration: formatMinutes(totalMinutes) })}
        </p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {["1", "2", "3", "4", "5", "6", "7"].map((day) => (
            <div key={day}>
              <label htmlFor={`schedule-day-${day}`} className={labelClass}>
                {t(`schedule.weekdays.${day}`)}
              </label>
              <input
                id={`schedule-day-${day}`}
                type="number"
                min="0"
                max="24"
                step="0.5"
                value={hours[day]}
                onChange={(e) => setHours({ ...hours, [day]: e.target.value })}
                className={inputClass}
              />
            </div>
          ))}
        </div>
        {target !== "agency" ? (
          <p className="text-xs text-muted-foreground">{t("schedule.overrideNote")}</p>
        ) : null}
      </div>
      <DialogFooter error={error} saving={saving} onClose={onClose} onSave={save} />
    </DialogShell>
  );
}
