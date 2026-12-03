"use client";
import React, { useState, useEffect } from "react";
import BaseModal from "@/assets/modals/BaseModal/BaseModal";
import PdpButton from "@/assets/buttons/button";
import {
  formatDisplayDateTime,
  parseDateTimeAsUtc,
} from "@/components/create-blog/createBlog.utils";

const HOURS = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"];
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));

function getTodayDateString() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function parseInitialDateTime(isoOrString) {
  const pad = (n) => String(n).padStart(2, "0");
  if (!isoOrString) {
    const futureTime = new Date();
    futureTime.setHours(futureTime.getHours() + 1);
    futureTime.setMinutes(0);
    const dateStr = `${futureTime.getFullYear()}-${pad(futureTime.getMonth() + 1)}-${pad(futureTime.getDate())}`;
    const h24 = futureTime.getHours();
    const period = h24 >= 12 ? "PM" : "AM";
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return {
      date: dateStr,
      hour: String(h12).padStart(2, "0"),
      minute: "00",
      period,
    };
  }

  const scheduledDate = parseDateTimeAsUtc(isoOrString);
  if (!Number.isNaN(scheduledDate.getTime())) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(scheduledDate);
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    const h24 = Number(values.hour);
    return {
      date: `${values.year}-${values.month}-${values.day}`,
      hour: String(h24 % 12 || 12).padStart(2, "0"),
      minute: values.minute,
      period: h24 >= 12 ? "PM" : "AM",
    };
  }

  return {
    date: getTodayDateString(),
    hour: "09",
    minute: "00",
    period: "AM",
  };
}

function buildIsoTimestamp(date, hour, minute, period) {
  if (!date || !hour || !minute || !period) return "";
  const hNum = parseInt(hour, 10);
  let h24 = hNum;
  if (period === "PM" && hNum !== 12) {
    h24 = hNum + 12;
  } else if (period === "AM" && hNum === 12) {
    h24 = 0;
  }
  const h24Str = String(h24).padStart(2, "0");
  const mStr = String(minute).padStart(2, "0");
  return `${date}T${h24Str}:${mStr}:00+05:30`;
}

export default function ScheduleBlogModal({
  isOpen,
  blog,
  onClose,
  onSaveSchedule,
  onPublishImmediately,
  isLoading = false,
}) {
  const [date, setDate] = useState(getTodayDateString());
  const [hour, setHour] = useState("09");
  const [minute, setMinute] = useState("00");
  const [period, setPeriod] = useState("AM");

  useEffect(() => {
    if (isOpen && blog) {
      const raw = blog.scheduledAt || blog.scheduled_at || "";
      const parsed = parseInitialDateTime(raw);
      setDate(parsed.date);
      setHour(parsed.hour);
      setMinute(parsed.minute);
      setPeriod(parsed.period);
    }
  }, [isOpen, blog]);

  if (!isOpen || !blog) return null;

  const currentScheduledIso = buildIsoTimestamp(date, hour, minute, period);

  const handleUpdate = () => {
    if (!date) {
      window.addSnackbar?.("Please select a date to schedule", "error");
      return;
    }
    const localIsoString = buildIsoTimestamp(date, hour, minute, period);
    const scheduledTime = new Date(localIsoString).getTime();
    if (Number.isNaN(scheduledTime) || scheduledTime <= Date.now()) {
      window.addSnackbar?.("Please select a future date and time", "error");
      return;
    }

    onSaveSchedule(new Date(localIsoString).toISOString(), localIsoString);
  };

  return (
    <BaseModal title="📅 Publishing Schedule" onClose={onClose}>
      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        <div>
          <h4 style={{ margin: "0 0 4px", fontSize: "15px", color: "#0f172a" }}>
            {blog.title || "Untitled Blog"}
          </h4>
          <p style={{ margin: 0, fontSize: "13px", color: "#64748b" }}>
            {blog.scheduledAt || blog.scheduled_at ? (
              <>
                Currently scheduled for:{" "}
                <strong>{formatDisplayDateTime(blog.scheduledAt || blog.scheduled_at)}</strong>
              </>
            ) : (
              "Schedule this blog for a future date and time."
            )}
          </p>
        </div>

        <div
          style={{
            background: "#f8fafc",
            border: "1px solid #e2e8f0",
            borderRadius: "12px",
            padding: "16px",
            display: "flex",
            flexDirection: "column",
            gap: "14px",
          }}
        >
          {/* DATE PICKER */}
          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <label
              htmlFor="modal-scheduled-date"
              style={{ fontSize: "13px", fontWeight: 600, color: "#334155" }}
            >
              Select Date:
            </label>
            <input
              id="modal-scheduled-date"
              type="date"
              className="pdp-textbox-input"
              style={{
                height: "44px",
                padding: "8px 14px",
                border: "1px solid #cbd5e1",
                borderRadius: "8px",
                fontSize: "14px",
                background: "#ffffff",
                width: "100%",
                color: "#0f172a",
              }}
              min={getTodayDateString()}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>

          {/* TIME & AM/PM SELECTOR */}
          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <label style={{ fontSize: "13px", fontWeight: 600, color: "#334155" }}>
              Select Time:
            </label>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              {/* Hour Dropdown */}
              <select
                aria-label="Select hour"
                value={hour}
                onChange={(e) => setHour(e.target.value)}
                style={{
                  height: "42px",
                  padding: "0 12px",
                  border: "1px solid #cbd5e1",
                  borderRadius: "8px",
                  fontSize: "14px",
                  background: "#ffffff",
                  color: "#0f172a",
                  fontWeight: 500,
                  cursor: "pointer",
                  minWidth: "70px",
                }}
              >
                {HOURS.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>

              <span style={{ fontSize: "16px", fontWeight: 700, color: "#64748b" }}>:</span>

              {/* Minute Dropdown */}
              <select
                aria-label="Select minute"
                value={minute}
                onChange={(e) => setMinute(e.target.value)}
                style={{
                  height: "42px",
                  padding: "0 12px",
                  border: "1px solid #cbd5e1",
                  borderRadius: "8px",
                  fontSize: "14px",
                  background: "#ffffff",
                  color: "#0f172a",
                  fontWeight: 500,
                  cursor: "pointer",
                  minWidth: "70px",
                }}
              >
                {MINUTES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>

              {/* AM / PM Segmented Control */}
              <div
                style={{
                  display: "inline-flex",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  overflow: "hidden",
                  marginLeft: "4px",
                }}
              >
                <button
                  type="button"
                  onClick={() => setPeriod("AM")}
                  style={{
                    height: "42px",
                    padding: "0 16px",
                    border: "none",
                    background: period === "AM" ? "var(--Primary, #0466c8)" : "#ffffff",
                    color: period === "AM" ? "#ffffff" : "#475569",
                    fontWeight: 600,
                    fontSize: "13px",
                    cursor: "pointer",
                    transition: "all 0.15s ease",
                  }}
                >
                  AM
                </button>
                <button
                  type="button"
                  onClick={() => setPeriod("PM")}
                  style={{
                    height: "42px",
                    padding: "0 16px",
                    border: "none",
                    borderLeft: "1px solid #cbd5e1",
                    background: period === "PM" ? "var(--Primary, #0466c8)" : "#ffffff",
                    color: period === "PM" ? "#ffffff" : "#475569",
                    fontWeight: 600,
                    fontSize: "13px",
                    cursor: "pointer",
                    transition: "all 0.15s ease",
                  }}
                >
                  PM
                </button>
              </div>
            </div>
          </div>

          <span
            style={{
              fontSize: "12px",
              color: "#0369a1",
              background: "#e0f2fe",
              padding: "4px 10px",
              borderRadius: "6px",
              alignSelf: "flex-start",
            }}
          >
            🌐 Timezone: Indian Standard Time (+05:30)
          </span>

          {currentScheduledIso && (
            <p style={{ margin: "2px 0 0", fontSize: "13px", color: "#475569" }}>
              New scheduled time:{" "}
              <strong style={{ color: "#0f172a" }}>
                {formatDisplayDateTime(currentScheduledIso)}
              </strong>
            </p>
          )}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "10px",
            flexWrap: "wrap",
            paddingTop: "6px",
          }}
        >
          {onPublishImmediately && (
            <PdpButton
              type="button"
              variant="outline"
              size="sm"
              onClick={onPublishImmediately}
              disabled={isLoading}
              title="Remove scheduling and publish immediately"
            >
              🚀 Publish Immediately
            </PdpButton>
          )}

          <div style={{ display: "flex", gap: "8px", marginLeft: "auto" }}>
            <PdpButton
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={isLoading}
            >
              Cancel
            </PdpButton>

            <PdpButton
              type="button"
              variant="primary"
              size="sm"
              onClick={handleUpdate}
              disabled={isLoading}
            >
              {isLoading ? "Saving..." : "Save Schedule"}
            </PdpButton>
          </div>
        </div>
      </div>
    </BaseModal>
  );
}
