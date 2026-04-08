"use client";

import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";

interface DateTimePickerProps {
  value: Date | null;
  onChange: (date: Date | null) => void;
  minDate?: Date;
  maxDate?: Date;
  placeholder?: string;
  required?: boolean;
}

export default function DateTimePicker({
  value,
  onChange,
  minDate,
  maxDate,
  placeholder = "Select date & time...",
  required,
}: DateTimePickerProps) {
  return (
    <>
      {/* Dark theme overrides injected via a style tag */}
      <style>{`
        /* ── Popper / Calendar container ───────────────────────── */
        .rdp-popper .react-datepicker {
          background: #111111;
          border: 1px solid #2a2a2a;
          border-radius: 16px;
          font-family: inherit;
          box-shadow: 0 20px 60px rgba(0,0,0,0.8);
          overflow: hidden;
          color: #f5f6f8;
        }
        .react-datepicker__triangle {
          display: none;
        }
        /* ── Header ────────────────────────────────────────────── */
        .react-datepicker__header {
          background: #0d0d0d;
          border-bottom: 1px solid #222222;
          padding: 12px 8px 8px;
        }
        .react-datepicker__current-month,
        .react-datepicker-time__header,
        .react-datepicker__day-name {
          color: #f5f6f8;
          font-weight: 700;
          font-size: 12px;
        }
        .react-datepicker__day-name {
          color: #64748b;
          font-size: 10px;
          text-transform: uppercase;
          letter-spacing: 0.1em;
        }
        /* ── Navigation arrows ─────────────────────────────────── */
        .react-datepicker__navigation-icon::before {
          border-color: #64748b;
        }
        .react-datepicker__navigation:hover .react-datepicker__navigation-icon::before {
          border-color: #ccff00;
        }
        /* ── Days ──────────────────────────────────────────────── */
        .react-datepicker__day {
          color: #94a3b8;
          border-radius: 8px;
          font-size: 12px;
          transition: all 0.15s;
        }
        .react-datepicker__day:hover {
          background: rgba(204,255,0,0.15);
          color: #ccff00;
        }
        .react-datepicker__day--today {
          color: #ccff00;
          font-weight: 800;
        }
        .react-datepicker__day--selected,
        .react-datepicker__day--keyboard-selected {
          background: #ccff00 !important;
          color: #000 !important;
          font-weight: 800;
        }
        .react-datepicker__day--disabled {
          color: #2a2a2a !important;
          cursor: not-allowed;
        }
        .react-datepicker__day--outside-month {
          color: #333;
        }
        /* ── Time picker ───────────────────────────────────────── */
        .react-datepicker__time-container {
          border-left: 1px solid #222222;
        }
        .react-datepicker__time {
          background: #111111;
        }
        .react-datepicker__time-list-item {
          color: #94a3b8;
          font-size: 12px;
          transition: all 0.15s;
        }
        .react-datepicker__time-list-item:hover {
          background: rgba(204,255,0,0.1) !important;
          color: #ccff00 !important;
        }
        .react-datepicker__time-list-item--selected {
          background: #ccff00 !important;
          color: #000 !important;
          font-weight: 800;
        }
        .react-datepicker__time-list-item--disabled {
          color: #2a2a2a !important;
        }
        /* ── Input ─────────────────────────────────────────────── */
        .rdp-input {
          width: 100%;
          background: #0a0a0a;
          border: 1px solid #222222;
          border-radius: 12px;
          padding: 14px 16px;
          color: #f5f6f8;
          font-size: 14px;
          outline: none;
          transition: border-color 0.2s, box-shadow 0.2s;
          cursor: pointer;
        }
        .rdp-input:focus {
          border-color: #ccff00;
          box-shadow: 0 0 0 1px #ccff00;
        }
        .rdp-input::placeholder {
          color: rgba(148,163,184,0.5);
        }
      `}</style>

      <DatePicker
        selected={value}
        onChange={onChange}
        showTimeSelect
        timeFormat="hh:mm aa"
        timeIntervals={15}
        dateFormat="MMM d, yyyy  •  hh:mm aa"
        minDate={minDate}
        maxDate={maxDate}
        placeholderText={placeholder}
        required={required}
        popperClassName="rdp-popper"
        customInput={
          <input
            className="rdp-input"
            readOnly
          />
        }
      />
    </>
  );
}
