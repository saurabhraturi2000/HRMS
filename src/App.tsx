import { useEffect, useMemo, useState } from "react";
import "./App.css";
import {
  type AttendanceStatus,
  useAttendanceStore,
} from "./store/attendanceStore";

const weekDays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const statusLabels: Record<AttendanceStatus, string> = {
  none: "Unmarked",
  present: "Present",
  absent: "Absent",
  sick: "Sick Leave",
  casual: "Casual Leave",
};

const monthKeyFromDate = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
};

const dateKeyFromParts = (monthKey: string, day: number) => {
  const dayValue = String(day).padStart(2, "0");
  return `${monthKey}-${dayValue}`;
};

const parseMonthKey = (monthKey: string) => {
  const [year, month] = monthKey.split("-").map(Number);
  return new Date(year, month - 1, 1);
};

const addMonths = (date: Date, delta: number) => {
  return new Date(date.getFullYear(), date.getMonth() + delta, 1);
};

const formatMonthLabel = (date: Date) => {
  return date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
};

const isWeekendHoliday = (date: Date) => {
  const day = date.getDay();
  if (day === 0) return true;
  if (day === 6) {
    const weekOfMonth = Math.ceil(date.getDate() / 7);
    return weekOfMonth === 2 || weekOfMonth === 4;
  }
  return false;
};

function App() {
  const {
    attendance,
    sickTotal,
    casualTotal,
    viewMonth,
    setStatus,
    clearStatus,
    setTotals,
    setViewMonth,
  } = useAttendanceStore();

  const [onboardingStep, setOnboardingStep] = useState(1);
  const [onboardingComplete, setOnboardingComplete] = useState(false);
  const onboardingDefaults = {
    fullName: "",
    joinDate: "",
    workEmail: "",
  };
  const [onboardingData, setOnboardingData] = useState(onboardingDefaults);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [bulkStart, setBulkStart] = useState("");
  const [bulkEnd, setBulkEnd] = useState("");
  const [bulkStatus, setBulkStatus] = useState<AttendanceStatus>("present");

  useEffect(() => {
    const stored = localStorage.getItem("hrms-onboarding");
    if (!stored) return;
    try {
      const parsed = JSON.parse(stored) as Partial<typeof onboardingData>;
      setOnboardingData({ ...onboardingDefaults, ...parsed });
      setOnboardingComplete(true);
    } catch {
      localStorage.removeItem("hrms-onboarding");
    }
  }, []);

  const monthDate = parseMonthKey(viewMonth);
  const daysInMonth = new Date(
    monthDate.getFullYear(),
    monthDate.getMonth() + 1,
    0,
  ).getDate();
  const startDay = new Date(
    monthDate.getFullYear(),
    monthDate.getMonth(),
    1,
  ).getDay();

  const todayKey = monthKeyFromDate(new Date());
  const todayDay = new Date().getDate();

  const monthStats = useMemo(() => {
    const prefix = `${viewMonth}-`;
    let present = 0;
    let absent = 0;
    let sick = 0;
    let casual = 0;

    Object.entries(attendance).forEach(([key, value]) => {
      if (!key.startsWith(prefix)) return;
      if (value === "present") present += 1;
      if (value === "absent") absent += 1;
      if (value === "sick") sick += 1;
      if (value === "casual") casual += 1;
    });

    return { present, absent, sick, casual };
  }, [attendance, viewMonth]);

  const totals = useMemo(() => {
    const allValues = Object.values(attendance);
    const sickUsed = allValues.filter((value) => value === "sick").length;
    const casualUsed = allValues.filter((value) => value === "casual").length;

    return {
      sickUsed,
      casualUsed,
      sickLeft: Math.max(sickTotal - sickUsed, 0),
      casualLeft: Math.max(casualTotal - casualUsed, 0),
    };
  }, [attendance, sickTotal, casualTotal]);

  const daySlots = useMemo(() => {
    const slots: Array<{ day: number | null; key: string }> = [];
    for (let i = 0; i < startDay; i += 1) {
      slots.push({ day: null, key: `blank-${i}` });
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      slots.push({ day, key: dateKeyFromParts(viewMonth, day) });
    }
    return slots;
  }, [daysInMonth, startDay, viewMonth]);

  useEffect(() => {
    if (!selectedDate) return;
    if (selectedDate.startsWith(`${viewMonth}-`)) return;
    setSelectedDate(null);
  }, [selectedDate, viewMonth]);

  const handleStatusChange = (status: AttendanceStatus) => {
    if (!selectedDate) return;
    if (status === "none") {
      clearStatus(selectedDate);
      return;
    }
    setStatus(selectedDate, status);
  };

  const updateOnboardingField = (
    field: keyof typeof onboardingData,
    value: string,
  ) => {
    setOnboardingData((prev) => ({ ...prev, [field]: value }));
  };

  const stepOneReady =
    (onboardingData.fullName ?? "").trim() !== "" &&
    (onboardingData.joinDate ?? "") !== "" &&
    (onboardingData.workEmail ?? "").trim() !== "";

  const finishOnboarding = () => {
    localStorage.setItem("hrms-onboarding", JSON.stringify(onboardingData));
    setOnboardingComplete(true);

    if (!onboardingData.joinDate) return;
    const start = new Date(onboardingData.joinDate);
    if (Number.isNaN(start.getTime())) return;
    const today = new Date();
    const end = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate(),
    );
    if (start > end) return;

    const cursor = new Date(start);
    while (cursor <= end) {
      if (!isWeekendHoliday(cursor)) {
        const key = dateKeyFromParts(
          monthKeyFromDate(cursor),
          cursor.getDate(),
        );
        setStatus(key, "present");
      }
      cursor.setDate(cursor.getDate() + 1);
    }
  };

  const applyBulkUpdate = () => {
    if (!bulkStart || !bulkEnd) return;
    const start = new Date(bulkStart);
    const end = new Date(bulkEnd);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return;
    if (start > end) return;

    const cursor = new Date(start);
    while (cursor <= end) {
      const key = dateKeyFromParts(monthKeyFromDate(cursor), cursor.getDate());
      if (bulkStatus === "none") {
        clearStatus(key);
      } else {
        setStatus(key, bulkStatus);
      }
      cursor.setDate(cursor.getDate() + 1);
    }
  };

  const exportMonthToCsv = () => {
    const rows = [["Date", "Status"]];
    for (let day = 1; day <= daysInMonth; day += 1) {
      const key = dateKeyFromParts(viewMonth, day);
      const date = new Date(
        Number(viewMonth.split("-")[0]),
        Number(viewMonth.split("-")[1]) - 1,
        day,
      );
      const dateLabel = date.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
      const status = attendance[key] ?? "none";
      const label =
        status === "none" && isWeekendHoliday(date)
          ? "Weekend"
          : statusLabels[status];
      rows.push([`'${dateLabel}`, label]);
    }

    const csv = rows.map((row) => row.map((cell) => `"${cell}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const fileName = `attendance-${viewMonth}.csv`;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="app">
      {!onboardingComplete ? (
        <section className="onboarding">
          <div className="onboarding-card">
            <p className="eyebrow">Welcome to HRMS</p>
            <h1>Let’s set up your profile</h1>
            <p className="panel-subtitle">
              Step {onboardingStep} of 2 — This helps personalize leave tracking
              and approvals.
            </p>

            <div className="onboarding-steps">
              <div
                className={`step-pill ${onboardingStep === 1 ? "active" : ""}`}
              >
                Basics
              </div>
              <div
                className={`step-pill ${onboardingStep === 2 ? "active" : ""}`}
              >
                Review
              </div>
            </div>

            {onboardingStep === 1 && (
              <div className="onboarding-grid">
                <div className="input-stack">
                  <label htmlFor="fullName">Full name</label>
                  <input
                    id="fullName"
                    type="text"
                    placeholder="e.g. Priya Sharma"
                    value={onboardingData.fullName}
                    onChange={(event) =>
                      updateOnboardingField("fullName", event.target.value)
                    }
                  />
                </div>
                <div className="input-stack">
                  <label htmlFor="joinDate">Date of joining</label>
                  <input
                    id="joinDate"
                    type="date"
                    value={onboardingData.joinDate}
                    onChange={(event) =>
                      updateOnboardingField("joinDate", event.target.value)
                    }
                  />
                </div>
                <div className="input-stack">
                  <label htmlFor="workEmail">Work email</label>
                  <input
                    id="workEmail"
                    type="email"
                    placeholder="name@company.com"
                    value={onboardingData.workEmail}
                    onChange={(event) =>
                      updateOnboardingField("workEmail", event.target.value)
                    }
                  />
                </div>
              </div>
            )}

            {onboardingStep === 2 && (
              <div className="onboarding-summary">
                <div>
                  <p className="summary-label">Full name</p>
                  <p className="summary-value">{onboardingData.fullName}</p>
                </div>
                <div>
                  <p className="summary-label">Date of joining</p>
                  <p className="summary-value">{onboardingData.joinDate}</p>
                </div>
                <div>
                  <p className="summary-label">Work email</p>
                  <p className="summary-value">{onboardingData.workEmail}</p>
                </div>
              </div>
            )}

            <div className="onboarding-actions">
              {onboardingStep > 1 && (
                <button
                  className="ghost"
                  onClick={() => setOnboardingStep((prev) => prev - 1)}
                >
                  Back
                </button>
              )}
              {onboardingStep < 2 && (
                <button
                  className="primary"
                  onClick={() => setOnboardingStep((prev) => prev + 1)}
                  disabled={!stepOneReady}
                >
                  Continue
                </button>
              )}
              {onboardingStep === 2 && (
                <button className="primary" onClick={finishOnboarding}>
                  Finish setup
                </button>
              )}
            </div>
          </div>
        </section>
      ) : (
        <>
          <header className="topbar">
            <div>
              <p className="eyebrow">HRMS Attendance</p>
              <h1>Team Attendance Dashboard</h1>
              <p className="panel-subtitle">
                Welcome back, {onboardingData.fullName || "team member"}.
              </p>
            </div>
            <div className="month-controls">
              <button
                className="ghost"
                onClick={() =>
                  setViewMonth(monthKeyFromDate(addMonths(monthDate, -1)))
                }
              >
                Prev
              </button>
              <div className="month-label">{formatMonthLabel(monthDate)}</div>
              <button
                className="ghost"
                onClick={() =>
                  setViewMonth(monthKeyFromDate(addMonths(monthDate, 1)))
                }
              >
                Next
              </button>
              <button
                className="primary"
                onClick={() => setViewMonth(todayKey)}
              >
                This Month
              </button>
              <button
                className="ghost"
                onClick={() => setOnboardingComplete(false)}
              >
                Edit Profile
              </button>
              <button className="primary" onClick={exportMonthToCsv}>
                Export Month
              </button>
            </div>
          </header>

          <section className="stats-grid">
            <div className="stat-card">
              <p>Present</p>
              <h2>{monthStats.present}</h2>
              <span className="stat-note">This month</span>
            </div>
            <div className="stat-card">
              <p>Absent</p>
              <h2>{monthStats.absent}</h2>
              <span className="stat-note">This month</span>
            </div>
            <div className="stat-card">
              <p>Sick Leaves Left</p>
              <h2>{totals.sickLeft}</h2>
              <span className="stat-note">{totals.sickUsed} used</span>
            </div>
            <div className="stat-card">
              <p>Casual Leaves Left</p>
              <h2>{totals.casualLeft}</h2>
              <span className="stat-note">{totals.casualUsed} used</span>
            </div>
          </section>

          <section className="dashboard-grid">
            <div className="calendar">
              <div className="calendar-header">
                {weekDays.map((day) => (
                  <div key={day} className="calendar-weekday">
                    {day}
                  </div>
                ))}
              </div>
              <div className="calendar-grid">
                {daySlots.map(({ day, key }) => {
                  if (!day) {
                    return <div key={key} className="day blank" />;
                  }

                  const status = attendance[key] ?? "none";
                  const isToday = viewMonth === todayKey && day === todayDay;
                  const isSelected = key === selectedDate;
                  const date = new Date(
                    Number(viewMonth.split("-")[0]),
                    Number(viewMonth.split("-")[1]) - 1,
                    day,
                  );
                  const isWeekend = isWeekendHoliday(date);

                  return (
                    <button
                      key={key}
                      type="button"
                      className={`day ${isToday ? "today" : ""} ${
                        isSelected ? "selected" : ""
                      } ${isWeekend ? "weekend" : ""}`}
                      data-status={status}
                      onClick={() => setSelectedDate(key)}
                    >
                      <span className="day-number">{day}</span>
                      <span className="day-status">
                        {isWeekend && status === "none"
                          ? "Weekend"
                          : statusLabels[status]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <aside className="side-panel">
              <div className="panel-card">
                <h3>Update Attendance</h3>
                <p className="panel-subtitle">
                  {selectedDate
                    ? selectedDate
                    : "Select a date to update status"}
                </p>
                <div className="status-buttons">
                  {(
                    [
                      "present",
                      "absent",
                      "sick",
                      "casual",
                      "none",
                    ] as AttendanceStatus[]
                  ).map((status) => (
                    <button
                      key={status}
                      type="button"
                      className={`status-button ${status}`}
                      onClick={() => handleStatusChange(status)}
                      disabled={!selectedDate}
                    >
                      {statusLabels[status]}
                    </button>
                  ))}
                </div>
              </div>

              {/* <div className="panel-card">
                <h3>Bulk Update</h3>
                <p className="panel-subtitle">
                  Update previous days in one action
                </p>
                <div className="input-row">
                  <label htmlFor="bulkStart">Start date</label>
                  <input
                    id="bulkStart"
                    type="date"
                    value={bulkStart}
                    onChange={(event) => setBulkStart(event.target.value)}
                  />
                </div>
                <div className="input-row">
                  <label htmlFor="bulkEnd">End date</label>
                  <input
                    id="bulkEnd"
                    type="date"
                    value={bulkEnd}
                    onChange={(event) => setBulkEnd(event.target.value)}
                  />
                </div>
                <div className="input-row">
                  <label htmlFor="bulkStatus">Status</label>
                  <select
                    id="bulkStatus"
                    value={bulkStatus}
                    onChange={(event) =>
                      setBulkStatus(event.target.value as AttendanceStatus)
                    }
                  >
                    <option value="present">Present</option>
                    <option value="absent">Absent</option>
                    <option value="sick">Sick Leave</option>
                    <option value="casual">Casual Leave</option>
                    <option value="none">Clear</option>
                  </select>
                </div>
                <button
                  className="primary bulk-apply"
                  onClick={applyBulkUpdate}
                >
                  Apply to range
                </button>
              </div> */}

              <div className="panel-card">
                <h3>Leave Allowances</h3>
                <p className="panel-subtitle">Adjust annual leave totals</p>
                <div className="input-row">
                  <label htmlFor="sickTotal">Sick Total</label>
                  <input
                    id="sickTotal"
                    type="number"
                    min="0"
                    value={sickTotal}
                    onChange={(event) =>
                      setTotals(
                        Math.max(Number(event.target.value), 0),
                        casualTotal,
                      )
                    }
                  />
                </div>
                <div className="input-row">
                  <label htmlFor="casualTotal">Casual Total</label>
                  <input
                    id="casualTotal"
                    type="number"
                    min="0"
                    value={casualTotal}
                    onChange={(event) =>
                      setTotals(
                        sickTotal,
                        Math.max(Number(event.target.value), 0),
                      )
                    }
                  />
                </div>
              </div>

              {/* <div className="panel-card legend">
                <h3>Legend</h3>
                <div className="legend-row present">Present</div>
                <div className="legend-row absent">Absent</div>
                <div className="legend-row sick">Sick Leave</div>
                <div className="legend-row casual">Casual Leave</div>
                <div className="legend-row none">Unmarked</div>
              </div> */}
            </aside>
          </section>
        </>
      )}
    </div>
  );
}

export default App;
