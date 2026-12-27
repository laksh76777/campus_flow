import { useState, useMemo, useEffect } from "react";
import {
  Users,
  Search,
  FileText,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Mail,
  Phone,
  Award,
  RefreshCw,
  Eye,
  Download,
  Calendar,
  GraduationCap,
  Layers,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  Minimize2,
  Maximize2,
  ShieldAlert,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { getResumeViewUrl } from "../../utils/resumeHelper";
import { getPublicDepartments } from "../../services/authService";
import StudentDetailModal from "./StudentDetailModal";
import ModificationReviewModal from "./ModificationReviewModal";

export default function ManageStudents({
  students = [],
  dataStatus = "loaded",
  sessions = [],
  activeSessionId = "all",
  onSelectSession,
  onRefresh,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [internalSessionFilter, setInternalSessionFilter] = useState(activeSessionId || "all");
  const [branchFilter, setBranchFilter] = useState("all");
  const [backlogFilter, setBacklogFilter] = useState("all");
  const [placedFilter, setPlacedFilter] = useState("all"); // all | placed | unplaced
  const [onlyModificationRequests, setOnlyModificationRequests] = useState(false);
  const [selectedModification, setSelectedModification] = useState(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [programs, setPrograms] = useState([]);
  const [viewMode, setViewMode] = useState("hierarchical"); // 'hierarchical' | 'table'
  const [densityMode, setDensityMode] = useState("auto"); // 'auto' | 'compact' | 'comfortable'
  const [collapsedDepts, setCollapsedDepts] = useState({}); // { [deptName]: boolean }
  const [pageSize, setPageSize] = useState("all"); // 'all' | '50' | '100' | '250'
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    if (activeSessionId) {
      setInternalSessionFilter(activeSessionId);
    }
  }, [activeSessionId]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, internalSessionFilter, branchFilter, backlogFilter, placedFilter, onlyModificationRequests]);

  const handleSessionChange = (e) => {
    const val = e.target.value;
    setInternalSessionFilter(val);
    if (onSelectSession) onSelectSession(val);
  };

  useEffect(() => {
    getPublicDepartments()
      .then((response) => setPrograms(response.data || []))
      .catch((error) => {
        console.error("Could not load approved academic programs:", error);
        toast.error("Could not load program filters");
      });
  }, []);

  const handleManualRefresh = async () => {
    if (onRefresh) {
      setIsRefreshing(true);
      try {
        await onRefresh();
      } finally {
        setTimeout(() => setIsRefreshing(false), 500);
      }
    }
  };

  // Students with active pending modification requests from TPO
  const studentsWithPendingMod = useMemo(() => {
    return students.filter((s) =>
      Array.isArray(s.modificationRequests) &&
      s.modificationRequests.some((r) => r.status === "PENDING")
    );
  }, [students]);

  // Filtered students list
  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      const fullName = s.user?.fullName || s.fullName || "";
      const email = s.user?.email || s.email || "";
      const enrollment = s.enrollmentNumber || "";
      const program = programs.find((item) => item.code === s.programCode);
      const branch = program?.name || s.branch || s.department || "";

      const matchesSearch = !searchQuery.trim() || [
        fullName,
        email,
        enrollment,
        s.usn,
        s.phone,
        s.alternatePhone,
        branch,
      ].some((value) => String(value ?? "").toLowerCase().includes(searchQuery.trim().toLowerCase()));

      const sSessId = s.placementSession?._id || s.placementSession;
      const sSessYear = s.placementSession?.sessionYear || s.graduationYear;
      const selectedSession =
        internalSessionFilter === "all"
          ? null
          : sessions.find((sess) => String(sess._id) === String(internalSessionFilter));
      const matchesSession =
        internalSessionFilter === "all"
          ? true
          : sSessId
          ? String(sSessId) === String(internalSessionFilter)
          : selectedSession
          ? Number(sSessYear) === Number(selectedSession.sessionYear)
          : false;

      const matchesBranch =
        branchFilter === "all"
          ? true
          : branchFilter === "unresolved"
          ? !program
          : s.programCode === branchFilter || branch === branchFilter;

      const matchesBacklog =
        backlogFilter === "all"
          ? true
          : backlogFilter === "zero"
          ? (s.activeBacklogs ?? s.backlogs) === 0
          : (s.activeBacklogs ?? s.backlogs) > 0;

      const matchesPlaced =
        placedFilter === "all"
          ? true
          : placedFilter === "placed"
          ? s.isPlaced === true
          : s.isPlaced !== true;

      const matchesMod = onlyModificationRequests
        ? Array.isArray(s.modificationRequests) && s.modificationRequests.some((r) => r.status === "PENDING")
        : true;

      return matchesSearch && matchesSession && matchesBranch && matchesBacklog && matchesPlaced && matchesMod;
    });
  }, [students, programs, sessions, searchQuery, internalSessionFilter, branchFilter, backlogFilter, placedFilter, onlyModificationRequests]);

  useEffect(() => {
    if (pageSize === "all") return;
    const lastPage = Math.max(1, Math.ceil(filteredStudents.length / Number(pageSize)));
    setCurrentPage((page) => Math.min(page, lastPage));
  }, [filteredStudents.length, pageSize]);

  // Group filtered students by Department for hierarchical drill-down
  const departmentGroups = useMemo(() => {
    const groups = {};
    filteredStudents.forEach((student) => {
      const program = programs.find((p) => p.code === student.programCode);
      const deptName = program?.name || student.branch || student.department || "General Department";
      if (!groups[deptName]) {
        groups[deptName] = {
          name: deptName,
          program,
          students: []
        };
      }
      groups[deptName].students.push(student);
    });

    return Object.values(groups).sort((a, b) => a.name.localeCompare(b.name));
  }, [filteredStudents, programs]);

  const activeSessionObj = useMemo(() => {
    if (internalSessionFilter === "all") return null;
    return sessions.find((s) => s._id === internalSessionFilter || String(s.sessionYear) === String(internalSessionFilter)) || null;
  }, [internalSessionFilter, sessions]);

  // Calculate dynamic density (flexible line height for high volume 300+ students)
  const isCompact = useMemo(() => {
    if (densityMode === "compact") return true;
    if (densityMode === "comfortable") return false;
    // 'auto': Automatically compact when data increases (> 20 students)
    return filteredStudents.length > 20;
  }, [densityMode, filteredStudents.length]);

  const toggleDeptCollapse = (deptName) => {
    setCollapsedDepts((prev) => ({
      ...prev,
      [deptName]: !prev[deptName],
    }));
  };

  const toggleAllDepts = (expand = true) => {
    const updated = {};
    departmentGroups.forEach((g) => {
      updated[g.name] = !expand;
    });
    setCollapsedDepts(updated);
  };

  // Paginated students for Table view
  const paginatedStudents = useMemo(() => {
    if (pageSize === "all") return filteredStudents;
    const limit = Number(pageSize);
    const start = (currentPage - 1) * limit;
    return filteredStudents.slice(start, start + limit);
  }, [filteredStudents, pageSize, currentPage]);

  const totalPages = pageSize === "all" ? 1 : Math.ceil(filteredStudents.length / Number(pageSize));
  const activeFilterCount = [
    searchQuery.trim(),
    internalSessionFilter !== "all",
    branchFilter !== "all",
    backlogFilter !== "all",
    placedFilter !== "all",
    onlyModificationRequests,
  ].filter(Boolean).length;

  const clearFilters = () => {
    setSearchQuery("");
    setInternalSessionFilter("all");
    onSelectSession?.("all");
    setBranchFilter("all");
    setBacklogFilter("all");
    setPlacedFilter("all");
    setOnlyModificationRequests(false);
  };

  // Cohort statistics
  const stats = useMemo(() => {
    const total = students.length;
    const zeroBacklogs = students.filter(
      (s) => (s.activeBacklogs ?? s.backlogs) === 0
    ).length;
    const withResume = students.filter((s) => s.resume?.url).length;
    const placed = students.filter((s) => s.isPlaced === true).length;
    const cgpaValues = students
      .map((s) => s.verifiedCGPA ?? s.cgpa)
      .filter((cgpa) => typeof cgpa === "number" && Number.isFinite(cgpa));
    const avgCgpa =
      cgpaValues.length > 0
        ? (
            cgpaValues.reduce((totalCgpa, cgpa) => totalCgpa + cgpa, 0) /
            cgpaValues.length
          ).toFixed(2)
        : "N/A";

    return { total, zeroBacklogs, withResume, avgCgpa, placed };
  }, [students]);

  // Export filtered students to CSV / Excel spreadsheet
  const handleExportCSV = () => {
    if (filteredStudents.length === 0) {
      toast.error("No student records to export matching current filters");
      return;
    }

    const headers = [
      "S.No",
      "Candidate Name",
      "Enrollment ID",
      "Email Address",
      "Phone",
      "Department",
      "Semester",
      "Graduation Batch",
      "CGPA",
      "Active Backlogs",
      "10th Score (%)",
      "12th Score (%)",
      "Skills",
      "Placement Status",
      "Placed Company",
      "Package (LPA)",
      "Placed Role",
      "Resume Link"
    ];

    const escapeCsv = (val) => {
      if (val === null || val === undefined) return '""';
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    };

    const rows = filteredStudents.map((student, idx) => {
      const user = student.user || {};
      const skills = Array.isArray(student.skills) ? student.skills.join("; ") : "";
      const isPlaced = Boolean(student.isPlaced);
      const rawResume = student.resume?.url || student.resumeUrl || "";
      const resumeUrl = getResumeViewUrl(rawResume) || "";

      return [
        idx + 1,
        escapeCsv(user.fullName || student.fullName || ""),
        escapeCsv(student.enrollmentNumber || ""),
        escapeCsv(user.email || student.email || ""),
        escapeCsv(user.phone || student.phone || ""),
        escapeCsv(student.branch || ""),
        student.semester ?? "",
        student.graduationYear ?? "",
        student.cgpa ?? "",
        student.backlogs ?? 0,
        student.tenthPercentage ?? "",
        student.twelfthPercentage ?? "",
        escapeCsv(skills),
        isPlaced ? "Placed" : "Seeking Placement",
        escapeCsv(student.placedCompany || ""),
        student.placedPackage ?? "",
        escapeCsv(student.placedJobTitle || ""),
        escapeCsv(resumeUrl)
      ].join(",");
    });

    const csvContent = "\uFEFF" + [headers.join(","), ...rows].join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `CampusFlow_Students_Cohort_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filteredStudents.length} candidate records!`);
  };

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-100 bg-gradient-to-r from-white via-blue-50/40 to-indigo-50/50 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-md shadow-indigo-600/20"><Users className="h-5 w-5" /></div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">Registered Students</h2>
                <span className="rounded-full border border-indigo-100 bg-white px-2.5 py-1 text-[11px] font-bold text-indigo-700 shadow-xs">{filteredStudents.length.toLocaleString()} shown</span>
              </div>
              <p className="mt-1 text-xs leading-5 text-slate-500">Review student profiles, academic readiness, placement outcomes, and pending record changes.</p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <span className="rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs font-semibold text-slate-600">{stats.total.toLocaleString()} records</span>
            {onRefresh && <button type="button" onClick={handleManualRefresh} disabled={isRefreshing} aria-label="Refresh student records" title="Refresh student records" className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin text-indigo-600" : ""}`} /></button>}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 sm:p-5 lg:grid-cols-3 xl:grid-cols-6">
          <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3"><span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Students</span><p className="mt-1 text-xl font-black text-slate-900">{stats.total.toLocaleString()}</p><p className="mt-0.5 text-[10px] text-slate-500">in selected cohort</p></div>
          <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-3"><span className="text-[10px] font-bold uppercase tracking-wide text-blue-700">Average CGPA</span><p className="mt-1 text-xl font-black text-blue-800">{stats.avgCgpa}</p><p className="mt-0.5 text-[10px] text-blue-700/70">verified where available</p></div>
          <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-3"><span className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">Resume ready</span><p className="mt-1 text-xl font-black text-emerald-800">{stats.withResume.toLocaleString()}</p><p className="mt-0.5 text-[10px] text-emerald-700/70">profiles with a resume</p></div>
          <div className="rounded-2xl border border-violet-100 bg-violet-50/60 p-3"><span className="text-[10px] font-bold uppercase tracking-wide text-violet-700">No active backlog</span><p className="mt-1 text-xl font-black text-violet-800">{stats.zeroBacklogs.toLocaleString()}</p><p className="mt-0.5 text-[10px] text-violet-700/70">clear academic standing</p></div>
          <div className="rounded-2xl border border-teal-100 bg-teal-50/60 p-3"><span className="text-[10px] font-bold uppercase tracking-wide text-teal-700">Placed</span><p className="mt-1 text-xl font-black text-teal-800">{stats.placed.toLocaleString()}</p><p className="mt-0.5 text-[10px] text-teal-700/70">confirmed placements</p></div>
          <button type="button" onClick={() => setOnlyModificationRequests((current) => !current)} className={`rounded-2xl border p-3 text-left transition ${onlyModificationRequests ? "border-amber-300 bg-amber-100" : "border-amber-100 bg-amber-50/60 hover:border-amber-200 hover:bg-amber-50"}`}><span className="text-[10px] font-bold uppercase tracking-wide text-amber-800">Needs review</span><p className="mt-1 text-xl font-black text-amber-900">{studentsWithPendingMod.length.toLocaleString()}</p><p className="mt-0.5 text-[10px] text-amber-800/80">pending changes{onlyModificationRequests ? " · filtered" : " · view requests"}</p></button>
        </div>
      </section>

      {/* Search and Filters Toolbar */}
      <div className="space-y-3.5 rounded-3xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs">
        {/* Top Controls: Search Input + View Mode Switcher + Density + Export */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Search Box - Prominent, Spacious, Never Squished */}
          <div className="relative flex-1 max-w-xl w-full">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              aria-label="Search students"
              placeholder="Search by name, USN, email, phone, or department..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-10 pr-10 text-xs sm:text-sm text-slate-800 placeholder-slate-400 transition focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-3 focus:ring-indigo-500/10 shadow-2xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 transition"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Action Buttons & View Toggles */}
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap shrink-0">
            {/* View Mode Toggle: Department View vs Table */}
            <div className="flex items-center rounded-xl border border-slate-200 bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setViewMode("hierarchical")}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition flex items-center gap-1.5 ${
                  viewMode === "hierarchical"
                    ? "bg-white text-indigo-700 shadow-xs font-extrabold"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Department View</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition flex items-center gap-1.5 ${
                  viewMode === "table"
                    ? "bg-white text-indigo-700 shadow-xs font-extrabold"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>Table View</span>
              </button>
            </div>

            {/* Density / Line-Width Toggle */}
            <button
              type="button"
              onClick={() => setDensityMode(isCompact ? "comfortable" : "compact")}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition shadow-2xs ${
                isCompact
                  ? "border-indigo-600 bg-indigo-600 text-white hover:bg-indigo-700"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
              title={
                isCompact
                  ? "Currently in Compact Line View (ideal for 300+ records). Click to switch to Comfortable."
                  : "Currently in Comfortable View. Click to switch to Compact Line View."
              }
            >
              {isCompact ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              <span>{isCompact ? "Compact Lines" : "Comfortable"}</span>
            </button>

            {/* Table Page Size Selector (Available in Table View) */}
            {viewMode === "table" && (
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 shrink-0">
                <span className="hidden sm:inline">Rows:</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-xs font-bold text-slate-700 focus:border-indigo-500 focus:bg-white focus:outline-none transition shadow-2xs"
                >
                  <option value="all">All ({filteredStudents.length})</option>
                  <option value="50">50 / page</option>
                  <option value="100">100 / page</option>
                  <option value="250">250 / page</option>
                </select>
              </div>
            )}

            {/* Export Cohort CSV Button */}
            <button
              type="button"
              onClick={handleExportCSV}
              title="Download CSV spreadsheet of current student records"
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300/80 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs font-bold transition active:scale-95 shadow-xs"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Filter Selectors Strip */}
        <div className="flex items-center gap-2 flex-wrap pt-3 border-t border-slate-100">
          <div className="text-xs font-bold text-slate-500 mr-1 hidden sm:inline-block">
            Filter:
          </div>

          {/* Placement Session Filter */}
          <select
            value={internalSessionFilter}
            onChange={handleSessionChange}
            className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-semibold text-slate-700 focus:border-indigo-500 focus:bg-white focus:outline-none transition shadow-2xs min-w-44"
          >
            <option value="all">All Placement Sessions</option>
            {sessions.map((sess) => (
              <option key={sess._id} value={sess._id}>
                {sess.academicYear ? `${sess.academicYear} Session` : `Class of ${sess.sessionYear}`} {sess.isActive ? "• Active" : ""}
              </option>
            ))}
          </select>

          {/* Branch / Department Filter */}
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-semibold text-slate-700 focus:border-indigo-500 focus:bg-white focus:outline-none transition shadow-2xs min-w-40"
          >
            <option value="all">All Departments</option>
            {programs.map((program) => (
              <option key={program.code} value={program.code}>
                {program.name}
              </option>
            ))}
            {students.some((student) => !programs.some((program) => program.code === student.programCode)) && (
              <option value="unresolved">Legacy / needs program review</option>
            )}
          </select>

          {/* Backlogs Filter */}
          <select
            value={backlogFilter}
            onChange={(e) => setBacklogFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-semibold text-slate-700 focus:border-indigo-500 focus:bg-white focus:outline-none transition shadow-2xs min-w-36"
          >
            <option value="all">All Standing</option>
            <option value="zero">Zero Backlogs</option>
            <option value="has">With Backlogs</option>
          </select>

          {/* Placement Status Filter */}
          <select
            value={placedFilter}
            onChange={(e) => setPlacedFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-semibold text-slate-700 focus:border-indigo-500 focus:bg-white focus:outline-none transition shadow-2xs min-w-32"
          >
            <option value="all">All Status</option>
            <option value="placed">✓ Placed</option>
            <option value="unplaced">⏳ Unplaced</option>
          </select>

          {/* Active Filter Clear Button */}
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 rounded-xl bg-indigo-50 border border-indigo-200 px-2.5 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100 transition sm:ml-auto"
            >
              <X className="h-3.5 w-3.5" />
              <span>Clear filters ({activeFilterCount})</span>
            </button>
          )}
        </div>

        {/* Active Filter Results Info */}
        {activeFilterCount > 0 && (
          <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
            <span>
              Showing <strong className="text-slate-800 font-bold">{filteredStudents.length.toLocaleString()}</strong> of <strong className="text-slate-800 font-bold">{students.length.toLocaleString()}</strong> registered students
            </span>
          </div>
        )}
      </div>

      {/* Empty State */}
      {filteredStudents.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 mb-3">
            <Users className="h-6 w-6" />
          </div>
          <h3 className="text-sm font-bold text-slate-800">
            {dataStatus === "loading"
              ? "Loading student profiles"
              : dataStatus === "error"
              ? "Unable to load student profiles"
              : "No student profiles found"}
          </h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            {dataStatus === "loading"
              ? "Student records are being retrieved."
              : dataStatus === "error"
              ? "The student request failed. Check the admin session and API connection, then refresh."
              : searchQuery || branchFilter !== "all" || internalSessionFilter !== "all"
              ? "No registered students match the selected filter criteria."
              : "Students will appear here once they register and activate their academic profiles."}
          </p>
          {activeFilterCount > 0 && <button type="button" onClick={clearFilters} className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-indigo-700"><X className="h-3.5 w-3.5"/>Clear filters</button>}
          {dataStatus === "error" && onRefresh && <button type="button" onClick={handleManualRefresh} disabled={isRefreshing} className="mt-5 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"><RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}/>Try again</button>}
        </div>
      ) : viewMode === "hierarchical" ? (
        /* HIERARCHICAL VIEW: Session -> Department -> Student Names */
        <div className="space-y-6 animate-in fade-in-50 duration-150">
          {/* Active Session Scope Summary Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gradient-to-r from-blue-50/80 via-indigo-50/50 to-white border border-blue-200/80 rounded-2xl p-4 shadow-2xs">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs shrink-0">
                <Calendar className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-extrabold text-slate-900">
                    {activeSessionObj
                      ? `${activeSessionObj.name || activeSessionObj.academicYear || `Class of ${activeSessionObj.sessionYear}`}`
                      : "All Academic Cohorts & Sessions"}
                  </h3>
                  {activeSessionObj?.academicYear && (
                    <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 text-[10px] font-black border border-blue-200">
                      Session {activeSessionObj.academicYear}
                    </span>
                  )}
                  {isCompact && (
                    <span className="px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800 text-[10px] font-bold border border-indigo-200">
                      Compact Density (300+ Mode)
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Hierarchical Overview: {departmentGroups.length} Department{departmentGroups.length === 1 ? "" : "s"} • {filteredStudents.length} Candidate{filteredStudents.length === 1 ? "" : "s"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => toggleAllDepts(true)}
                className="px-2.5 py-1 text-[11px] font-bold rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition"
              >
                Expand All
              </button>
              <button
                type="button"
                onClick={() => toggleAllDepts(false)}
                className="px-2.5 py-1 text-[11px] font-bold rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition"
              >
                Collapse All
              </button>
            </div>
          </div>

          {/* Department Groups */}
          {departmentGroups.map((group) => {
            const deptStudents = group.students;
            const deptPlaced = deptStudents.filter((s) => s.isPlaced === true).length;
            const deptClean = deptStudents.filter((s) => (s.activeBacklogs ?? s.backlogs) === 0).length;
            const isDeptCollapsed = !!collapsedDepts[group.name];

            return (
              <div
                key={group.name}
                className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden transition-all"
              >
                {/* Department Header with Collapse Toggle */}
                <div
                  onClick={() => toggleDeptCollapse(group.name)}
                  role="button"
                  tabIndex={0}
                  aria-expanded={!isDeptCollapsed}
                  onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); toggleDeptCollapse(group.name); } }}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 sm:p-5 bg-gradient-to-r from-slate-50 to-white border-b border-slate-100 cursor-pointer select-none hover:bg-slate-100/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-slate-800 to-slate-900 text-white flex items-center justify-center font-bold shadow-xs shrink-0">
                      <GraduationCap className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-sm sm:text-base font-extrabold text-slate-900">
                          {group.name}
                        </h4>
                        {group.program?.degreeType && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold">
                            {group.program.degreeType} ({group.program.durationYears || 4} Yrs)
                          </span>
                        )}
                        <span className="text-slate-400">
                          {isDeptCollapsed ? (
                            <ChevronDown className="h-4 w-4 inline-block text-slate-400" />
                          ) : (
                            <ChevronUp className="h-4 w-4 inline-block text-slate-400" />
                          )}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {deptStudents.length} Student{deptStudents.length === 1 ? "" : "s"} enrolled • {isDeptCollapsed ? "Click to expand" : "Click to collapse"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-blue-50 text-blue-700 px-2.5 py-1 rounded-lg border border-blue-100">
                      <Users className="h-3 w-3" />
                      <span>{deptStudents.length} Total</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-lg border border-emerald-200">
                      <CheckCircle2 className="h-3 w-3" />
                      <span>{deptPlaced} Placed</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-indigo-50 text-indigo-700 px-2.5 py-1 rounded-lg border border-indigo-100">
                      <Award className="h-3 w-3" />
                      <span>{deptClean} 0 Backlogs</span>
                    </span>
                  </div>
                </div>

                {/* Student Cards in Department (Only rendered if expanded) */}
                {!isDeptCollapsed && (
                  isCompact ? (
                    /* COMPACT GRID for 300+ students (Reduced line width & vertical height) */
                    <div className="p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 bg-slate-50/30">
                      {deptStudents.map((student) => {
                        const name = student.user?.fullName || student.fullName || "Candidate";
                        const initial = name.charAt(0).toUpperCase();
                        const cgpa = student.verifiedCGPA ?? student.cgpa;
                        const backlogs = student.activeBacklogs ?? student.backlogs;
                        const hasResume = !!student.resume?.url;

                        return (
                          <div
                            key={student._id || student.enrollmentNumber}
                            onClick={() => setSelectedStudent(student)}
                            className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-2.5 hover:border-indigo-400 hover:shadow-xs cursor-pointer transition group"
                            title="Click to view complete student profile dossier"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-tr from-blue-600 to-indigo-600 text-white font-extrabold text-[11px] shadow-2xs">
                                {initial}
                              </div>
                              <div className="min-w-0 flex-1">
                                <h5 className="font-bold text-slate-900 text-xs truncate group-hover:text-blue-700 transition-colors">
                                  {name}
                                </h5>
                                <span className="font-mono text-[10px] text-slate-500 truncate block">
                                  {student.enrollmentNumber || student.usn || "No USN"}
                                </span>
                                {(student.phone || student.alternatePhone || student.user?.phone) && (
                                  <span className="font-mono text-[10px] text-slate-500 truncate block">
                                    📞 {student.phone || student.alternatePhone || student.user?.phone}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-1 mt-2 pt-2 border-t border-slate-100 text-[10px]">
                              <span className="font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">
                                CGPA: {cgpa ?? "—"}
                              </span>
                              <span
                                className={`font-bold px-1.5 py-0.5 rounded ${
                                  backlogs === 0
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-rose-50 text-rose-700"
                                }`}
                              >
                                {backlogs === 0 ? "0 Backlogs" : `${backlogs} Backlog`}
                              </span>
                              {student.isPlaced ? (
                                <span className="font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded truncate max-w-[70px]">
                                  ✓ Placed
                                </span>
                              ) : (
                                <span className="text-slate-400">Seeking</span>
                              )}
                            </div>

                            <div className="flex items-center justify-between gap-1.5 mt-2 pt-1.5 border-t border-slate-100">
                              <div>
                                {student.modificationRequests?.some((r) => r.status === "PENDING") && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedModification({
                                        student,
                                        request: student.modificationRequests.find((r) => r.status === "PENDING")
                                      });
                                    }}
                                    className="inline-flex items-center gap-0.5 rounded bg-amber-100 text-amber-950 border border-amber-300 px-1.5 py-0.5 text-[9px] font-black hover:bg-amber-200"
                                    title="Review requested modification"
                                  >
                                    <span>⚠️ Mod</span>
                                  </button>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5">
                                {hasResume && (
                                  <a
                                    href={getResumeViewUrl(student.resume.url)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="inline-flex items-center gap-0.5 rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 hover:bg-blue-100"
                                  >
                                  <FileText className="h-2.5 w-2.5" />
                                  <span>CV</span>
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedStudent(student);
                                }}
                                className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-slate-800"
                              >
                                <Eye className="h-2.5 w-2.5" />
                                <span>View</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    </div>
                  ) : (
                    /* COMFORTABLE GRID (Standard 3-column cards) */
                    <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                      {deptStudents.map((student) => {
                        const name = student.user?.fullName || student.fullName || "Candidate";
                        const email = student.user?.email || student.email || "No email available";
                        const initial = name.charAt(0).toUpperCase();
                        const cgpa = student.verifiedCGPA ?? student.cgpa;
                        const backlogs = student.activeBacklogs ?? student.backlogs;
                        const hasResume = !!student.resume?.url;

                        const sessObj = sessions.find((s) => s._id === (student.placementSession?._id || student.placementSession));
                        const sessionLabel = sessObj?.academicYear
                          ? `Session ${sessObj.academicYear}`
                          : sessObj?.name
                          ? sessObj.name
                          : student.graduationYear
                          ? `Class of ${student.graduationYear}`
                          : "General";

                        return (
                          <div
                            key={student._id || student.enrollmentNumber}
                            onClick={() => setSelectedStudent(student)}
                            className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-4 hover:border-indigo-300 hover:shadow-md cursor-pointer transition group"
                          >
                            <div>
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white font-black text-xs shadow-xs group-hover:scale-105 transition-transform">
                                    {initial}
                                  </div>
                                  <div className="min-w-0">
                                    <h5 className="font-bold text-slate-900 text-xs truncate group-hover:text-blue-700 transition-colors">
                                      {name}
                                    </h5>
                                    <span className="font-mono text-[10px] text-slate-500 font-semibold block">
                                      {student.enrollmentNumber || student.usn || "No USN"}
                                    </span>
                                  </div>
                                </div>

                                <span className="shrink-0 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold border border-slate-200">
                                  {sessionLabel}
                                </span>
                              </div>

                              <div className="flex items-center gap-1 text-[11px] text-slate-400 mt-2 truncate">
                                <Mail className="h-3 w-3 shrink-0" />
                                <span className="truncate">{email}</span>
                              </div>
                              <div className="flex items-center gap-1 text-[11px] text-slate-500 mt-1 truncate">
                                <Phone className="h-3 w-3 shrink-0 text-slate-400" />
                                <span className="truncate">{student.phone || student.alternatePhone || student.user?.phone || "No phone"}</span>
                              </div>

                              <div className="grid grid-cols-2 gap-2 mt-3 pt-3 border-t border-slate-100 text-center">
                                <div className="rounded-lg bg-slate-50 p-1.5 border border-slate-100">
                                  <span className="text-[9px] font-bold text-slate-400 block uppercase">CGPA</span>
                                  <span className="text-xs font-black text-blue-700">{cgpa ?? "N/A"}</span>
                                </div>
                                <div className="rounded-lg bg-slate-50 p-1.5 border border-slate-100">
                                  <span className="text-[9px] font-bold text-slate-400 block uppercase">Backlogs</span>
                                  <span className={`text-xs font-black ${backlogs === 0 ? "text-emerald-600" : "text-rose-600"}`}>
                                    {backlogs ?? 0}
                                  </span>
                                </div>
                              </div>
                            </div>

                            {student.modificationRequests?.some((r) => r.status === "PENDING") && (
                              <div
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedModification({
                                    student,
                                    request: student.modificationRequests.find((r) => r.status === "PENDING")
                                  });
                                }}
                                className="mt-2.5 rounded-xl border border-amber-300 bg-amber-50/90 p-2 flex items-center justify-between hover:bg-amber-100 transition cursor-pointer"
                              >
                                <div className="flex items-center gap-1.5 text-[10px] font-black text-amber-950">
                                  <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
                                  <span>Modification Requested</span>
                                </div>
                                <span className="text-[10px] font-extrabold text-amber-900 underline">
                                  Review Diff →
                                </span>
                              </div>
                            )}

                            <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-slate-100">
                              <div>
                                {student.isPlaced ? (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                                    ✓ Placed {student.placedCompany ? `• ${student.placedCompany}` : ""}
                                  </span>
                                ) : (
                                  <span className="text-[10px] font-semibold text-slate-400">
                                    ⏳ Seeking Placement
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5">
                                {hasResume && (
                                  <a
                                    href={getResumeViewUrl(student.resume.url)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-1 text-[10px] font-bold text-blue-700 border border-blue-200 hover:bg-blue-100 transition"
                                    title="Open resume"
                                  >
                                    <FileText className="h-2.5 w-2.5" />
                                    <span>CV</span>
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedStudent(student);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-slate-800 transition active:scale-95 shadow-2xs"
                                >
                                  <Eye className="h-3 w-3" />
                                  <span>View</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* TABLE VIEW: Flexible Density & Compact Lines for 300+ Records */
        <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs animate-in fade-in-50 duration-150">
          <div className="max-h-[750px] overflow-y-auto overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="sticky top-0 bg-slate-50/95 backdrop-blur-xs z-10 border-b border-slate-200 shadow-2xs">
                <tr className={`text-[11px] font-bold text-slate-500 uppercase tracking-wider ${isCompact ? "py-2" : "py-3.5"}`}>
                  <th className={`${isCompact ? "py-2 pl-4 pr-2" : "py-3.5 pl-5 pr-3"}`}>Student Candidate</th>
                  <th className={`${isCompact ? "py-2 px-2.5" : "py-3.5 px-3"}`}>Enrollment ID</th>
                  <th className={`${isCompact ? "py-2 px-2.5" : "py-3.5 px-3"}`}>Session Batch</th>
                  <th className={`${isCompact ? "py-2 px-2.5" : "py-3.5 px-3"}`}>Branch & Semester</th>
                  <th className={`${isCompact ? "py-2 px-2.5 text-center" : "py-3.5 px-3 text-center"}`}>CGPA</th>
                  <th className={`${isCompact ? "py-2 px-2.5 text-center" : "py-3.5 px-3 text-center"}`}>Backlogs</th>
                  <th className={`${isCompact ? "py-2 px-2.5 text-center" : "py-3.5 px-3 text-center"}`}>Placement</th>
                  <th className={`${isCompact ? "py-2 px-2.5" : "py-3.5 px-3"}`}>Skills</th>
                  <th className={`${isCompact ? "py-2 pl-2 pr-4 text-right" : "py-3.5 pl-3 pr-5 text-right"}`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {paginatedStudents.map((student) => {
                  const name =
                    student.user?.fullName || student.fullName || "Candidate";
                  const email =
                    student.user?.email || student.email || "No email available";
                  const initial = name.charAt(0).toUpperCase();
                  const cgpa = student.verifiedCGPA ?? student.cgpa;
                  const backlogs = student.activeBacklogs ?? student.backlogs;
                  const hasResume = !!student.resume?.url;

                  const sessObj = sessions.find((s) => s._id === (student.placementSession?._id || student.placementSession));
                  const sessionLabel = sessObj?.academicYear
                    ? `Session ${sessObj.academicYear}`
                    : sessObj?.name
                    ? sessObj.name
                    : student.graduationYear
                    ? `Class of ${student.graduationYear}`
                    : "General";

                  return (
                    <tr
                      key={student._id || student.enrollmentNumber}
                      onClick={() => setSelectedStudent(student)}
                      className="hover:bg-indigo-50/70 cursor-pointer transition-colors group"
                      title="Click to view full student dossier"
                    >
                      {/* Candidate Avatar & Name */}
                      <td className={`${isCompact ? "py-1.5 pl-4 pr-2" : "py-3.5 pl-5 pr-3"}`}>
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`flex shrink-0 items-center justify-center rounded-lg bg-gradient-to-tr from-blue-600 to-indigo-600 text-white font-extrabold shadow-2xs group-hover:scale-105 transition-transform ${
                              isCompact ? "h-7 w-7 text-[10px]" : "h-9 w-9 text-xs rounded-xl"
                            }`}
                          >
                            {initial}
                          </div>
                          <div className="min-w-0">
                            <div className="font-extrabold text-slate-900 leading-tight group-hover:text-blue-700 transition-colors truncate">
                              {name}
                            </div>
                            <div className="flex items-center gap-1 text-[10px] text-slate-400 mt-0.5 truncate max-w-[160px]">
                              <Mail className="h-2.5 w-2.5 shrink-0" />
                              <span className="truncate">{email}</span>
                            </div>
                            <div className="flex items-center gap-1 text-[10px] text-slate-500 truncate max-w-[160px]">
                              <Phone className="h-2.5 w-2.5 shrink-0 text-slate-400" />
                              <span className="truncate">{student.phone || student.alternatePhone || student.user?.phone || "—"}</span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Enrollment ID */}
                      <td className={`${isCompact ? "py-1.5 px-2.5" : "py-3.5 px-3"}`}>
                        <span className="font-mono text-[10px] font-bold text-slate-800 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200/60">
                          {student.enrollmentNumber || student.usn || "Not assigned"}
                        </span>
                      </td>

                      {/* Session Batch */}
                      <td className={`${isCompact ? "py-1.5 px-2.5" : "py-3.5 px-3"}`}>
                        <span className="font-bold text-[10px] text-blue-800 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-100 whitespace-nowrap">
                          {sessionLabel}
                        </span>
                      </td>

                      {/* Branch & Semester */}
                      <td className={`${isCompact ? "py-1.5 px-2.5 max-w-[200px]" : "py-3.5 px-3"}`}>
                        <div className="font-semibold text-slate-800 truncate text-xs">
                          {programs.find((program) => program.code === student.programCode)?.name
                            || student.branch || student.department || "General"}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          Sem {student.semester ?? student.currentSemester ?? "—"} • Batch of{" "}
                          {student.graduationYear ?? "—"}
                        </div>
                      </td>

                      {/* CGPA */}
                      <td className={`${isCompact ? "py-1.5 px-2.5 text-center" : "py-3.5 px-3 text-center"}`}>
                        <span
                          className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-xs font-extrabold ${
                            cgpa != null && cgpa >= 8.5
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : cgpa != null && cgpa >= 7.0
                              ? "bg-blue-50 text-blue-700 border border-blue-200"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          <Award className="h-3 w-3" />
                          <span>{cgpa ?? "N/A"}</span>
                        </span>
                      </td>

                      {/* Backlogs */}
                      <td className={`${isCompact ? "py-1.5 px-2.5 text-center" : "py-3.5 px-3 text-center"}`}>
                        {backlogs === 0 ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-full border border-emerald-200 whitespace-nowrap">
                            <CheckCircle2 className="h-3 w-3" />
                            <span>0 Active</span>
                          </span>
                        ) : backlogs == null ? (
                          <span className="text-[10px] text-slate-400">N/A</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded-full border border-rose-200 whitespace-nowrap">
                            <AlertCircle className="h-3 w-3" />
                            <span>{backlogs} Active</span>
                          </span>
                        )}
                      </td>

                      {/* Placement Status */}
                      <td className={`${isCompact ? "py-1.5 px-2.5 text-center" : "py-3.5 px-3 text-center"}`}>
                        {student.isPlaced === true ? (
                          <div className="flex flex-col items-center gap-0.5">
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-full border border-emerald-300 whitespace-nowrap">
                              ✓ Placed
                            </span>
                            {student.placedCompany && (
                              <span className="text-[9px] text-emerald-600 font-semibold truncate max-w-[75px]" title={student.placedCompany}>
                                {student.placedCompany}
                              </span>
                            )}
                          </div>
                        ) : student.isPlaced === false ? (
                          <span className="text-[10px] text-slate-400 font-medium">⏳ Seeking</span>
                        ) : (
                          <span className="text-[10px] text-slate-400 font-medium">—</span>
                        )}
                      </td>

                      {/* Skills */}
                      <td className={`${isCompact ? "py-1.5 px-2.5 max-w-[140px]" : "py-3.5 px-3 max-w-xs"}`}>
                        <div className="flex flex-wrap gap-1">
                          {(Array.isArray(student.skills) ? student.skills.slice(0, 2) : []).map((skill, i) => (
                            <span
                              key={i}
                              className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-medium text-slate-600 truncate max-w-[70px]"
                            >
                              {skill}
                            </span>
                          ))}
                          {Array.isArray(student.skills) && student.skills.length > 2 && (
                            <span className="text-[9px] text-slate-400 font-semibold">
                              +{student.skills.length - 2}
                            </span>
                          )}
                          {(!Array.isArray(student.skills) || student.skills.length === 0) && (
                            <span className="text-[9px] text-slate-400 italic">None</span>
                          )}
                        </div>
                      </td>

                      {/* Actions: View Profile & Resume */}
                      <td className={`${isCompact ? "py-1.5 pl-2 pr-4 text-right" : "py-3.5 pl-3 pr-5 text-right"}`}>
                        <div className="flex items-center justify-end gap-1.5">
                          {student.modificationRequests?.some((r) => r.status === "PENDING") && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedModification({
                                  student,
                                  request: student.modificationRequests.find((r) => r.status === "PENDING")
                                });
                              }}
                              className={`inline-flex items-center gap-1 rounded-lg bg-amber-100 font-extrabold text-amber-950 border border-amber-300 hover:bg-amber-200 transition ${
                                isCompact ? "px-1.5 py-0.5 text-[9px]" : "px-2.5 py-1 text-[11px] rounded-xl"
                              }`}
                              title="Review student modification request (Before vs After)"
                            >
                              <ShieldAlert className="h-3 w-3 text-amber-700" />
                              <span>Diff Mod</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedStudent(student);
                            }}
                            className={`inline-flex items-center gap-1 rounded-lg bg-slate-900 font-bold text-white hover:bg-slate-800 shadow-2xs transition active:scale-95 ${
                              isCompact ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-1 text-[11px] rounded-xl"
                            }`}
                            title="View complete student details"
                          >
                            <Eye className="h-3 w-3" />
                            <span>View</span>
                          </button>

                          {hasResume ? (
                            <a
                              href={getResumeViewUrl(student.resume.url)}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className={`inline-flex items-center gap-1 rounded-lg bg-blue-50 font-bold text-blue-700 border border-blue-200 hover:bg-blue-100 transition ${
                                isCompact ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-1 text-[11px] rounded-xl"
                              }`}
                              title="Open resume in new tab"
                            >
                              <FileText className="h-2.5 w-2.5" />
                              <span>Resume</span>
                              <ExternalLink className="h-2 w-2" />
                            </a>
                          ) : (
                            <span className="text-[10px] font-semibold text-slate-400 italic px-1">
                              —
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls for Table View when records exceed page size */}
          {pageSize !== "all" && totalPages > 1 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3.5 bg-slate-50/80 border-t border-slate-200 text-xs text-slate-600">
              <div>
                Showing{" "}
                <strong className="text-slate-900">
                  {(currentPage - 1) * Number(pageSize) + 1}
                </strong>{" "}
                to{" "}
                <strong className="text-slate-900">
                  {Math.min(currentPage * Number(pageSize), filteredStudents.length)}
                </strong>{" "}
                of <strong className="text-slate-900">{filteredStudents.length}</strong> students
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1 rounded-lg border border-slate-200 bg-white font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition"
                >
                  Previous
                </button>
                <span className="font-bold text-slate-800">
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1 rounded-lg border border-slate-200 bg-white font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Complete Student Profile Dossier Modal */}
      <StudentDetailModal
        student={selectedStudent}
        isOpen={!!selectedStudent}
        onClose={() => setSelectedStudent(null)}
        onStudentVerified={() => {
          setSelectedStudent(null);
          if (onRefresh) onRefresh();
        }}
      />

      {/* Modification Request Review Modal (Before vs After Diff & Approvals) */}
      <ModificationReviewModal
        isOpen={!!selectedModification}
        onClose={() => setSelectedModification(null)}
        student={selectedModification?.student}
        requestItem={selectedModification?.request}
        onReviewed={() => {
          setSelectedModification(null);
          if (onRefresh) onRefresh();
        }}
      />
    </div>
  );
}
