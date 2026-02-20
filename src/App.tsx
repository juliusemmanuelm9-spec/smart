import React, { useState, useEffect } from 'react';
import { 
  MapPin, 
  Users, 
  BarChart3, 
  Settings, 
  LogOut, 
  CheckCircle2, 
  Clock, 
  AlertCircle,
  Calendar,
  ChevronRight,
  ShieldCheck,
  Map as MapIcon,
  FileText,
  Plus,
  Play,
  Square,
  History,
  LayoutDashboard,
  GraduationCap,
  X
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { format, parseISO } from 'date-fns';
import { 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell
} from 'recharts';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { User, ClassSession, AttendanceRecord, StudentStat, AttendanceSession } from './types';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeClasses, setActiveClasses] = useState<ClassSession[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [lecturerSessions, setLecturerSessions] = useState<AttendanceSession[]>([]);
  const [lecturerClasses, setLecturerClasses] = useState<ClassSession[]>([]);
  const [recentRecords, setRecentRecords] = useState<AttendanceRecord[]>([]);
  const [showAddClassModal, setShowAddClassModal] = useState(false);

  // Mock Login for Demo
  const login = async (email: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/me?email=${email}`);
      if (!res.ok) throw new Error(`Server error: ${res.status}`);
      const contentType = res.headers.get("content-type");
      if (!contentType || !contentType.includes("application/json")) {
        throw new Error("Expected JSON response from server");
      }
      const data = await res.json();
      setUser(data);
      if (data.role === 'lecturer') setActiveTab('dashboard');
      if (data.role === 'admin') setActiveTab('analytics');
    } catch (err) {
      setError('Login failed');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      fetchData();
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${protocol}//${window.location.host}`);
      
      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'ATTENDANCE_MARKED') {
            if (user.role === 'lecturer') {
              fetchData(); // Refresh everything for lecturer
            }
            if (selectedSessionId === data.session_id) {
              setAttendanceRecords(prev => [
                {
                  id: Date.now().toString(),
                  session_id: data.session_id,
                  student_id: 'remote',
                  student_name: data.student_name,
                  timestamp: data.timestamp,
                  status: 'present'
                },
                ...prev
              ]);
            }
          }
        } catch (err) {
          console.error('Failed to parse socket message:', err);
        }
      };

      return () => socket.close();
    }
  }, [user, selectedSessionId]);

  useEffect(() => {
    if (user && selectedSessionId) {
      const fetchAttendance = async () => {
        try {
          const res = await fetch(`/api/attendance/session/${selectedSessionId}`);
          if (!res.ok) throw new Error(`Server error: ${res.status}`);
          const data = await res.json();
          setAttendanceRecords(data);
        } catch (err) {
          console.error('Failed to fetch attendance:', err);
        }
      };
      fetchAttendance();
    }
  }, [user, selectedSessionId]);

  const fetchData = async () => {
    if (!user) return;
    try {
      if (user.role === 'student') {
        const [classesRes, statsRes] = await Promise.all([
          fetch('/api/classes/active'),
          fetch(`/api/stats/student/${user.id}`)
        ]);
        
        if (!classesRes.ok || !statsRes.ok) throw new Error("Failed to fetch student data");
        
        setActiveClasses(await classesRes.json());
        setStats(await statsRes.json());
        
        navigator.geolocation.getCurrentPosition(
          (pos) => setLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
          (err) => setError('Location access denied')
        );
      } else if (user.role === 'lecturer') {
        const [sessionsRes, classesRes, recentRes, statsRes] = await Promise.all([
          fetch(`/api/sessions/active?lecturer_id=${user.id}`),
          fetch(`/api/classes?lecturer_id=${user.id}`),
          fetch(`/api/attendance/recent?lecturer_id=${user.id}`),
          fetch(`/api/stats/lecturer/${user.id}`)
        ]);
        
        if (!sessionsRes.ok || !classesRes.ok || !recentRes.ok || !statsRes.ok) {
          throw new Error("Failed to fetch lecturer data");
        }
        
        const activeSess = await sessionsRes.json();
        setLecturerSessions(activeSess);
        setLecturerClasses(await classesRes.json());
        setRecentRecords(await recentRes.json());
        setStats(await statsRes.json());

        if (activeSess.length > 0 && !selectedSessionId) {
          setSelectedSessionId(activeSess[0].id);
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  const markAttendance = async (sessionId: string) => {
    if (!location) return;
    try {
      const res = await fetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: sessionId,
          student_id: user?.id,
          lat: location.lat,
          lng: location.lng
        })
      });
      if (res.ok) {
        alert('Attendance marked successfully!');
        fetchData();
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to mark attendance');
      }
    } catch (err) {
      alert('Error marking attendance');
    }
  };

  const startSession = async (classId: string) => {
    try {
      const res = await fetch('/api/sessions/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ class_id: classId })
      });
      if (res.ok) {
        fetchData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const stopSession = async (sessionId: string) => {
    try {
      const res = await fetch('/api/sessions/stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sessionId })
      });
      if (res.ok) {
        fetchData();
        if (selectedSessionId === sessionId) setSelectedSessionId(null);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const addClass = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const data = {
      name: formData.get('name'),
      course_code: formData.get('course_code'),
      lecturer_id: user?.id,
      latitude: parseFloat(formData.get('latitude') as string),
      longitude: parseFloat(formData.get('longitude') as string),
      radius: parseInt(formData.get('radius') as string),
      building: formData.get('building'),
      room: formData.get('room'),
      schedule: formData.get('schedule')
    };

    try {
      const res = await fetch('/api/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      if (res.ok) {
        setShowAddClassModal(false);
        fetchData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 font-sans">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-[#161d2e] p-8 rounded-3xl shadow-2xl max-w-md w-full border border-white/10"
        >
          <div className="flex flex-col items-center mb-8">
            <div className="w-16 h-16 bg-gradient-to-br from-[#0f766e] to-[#14b8a6] rounded-2xl flex items-center justify-center mb-4 shadow-lg shadow-teal-500/20">
              <MapPin className="text-white w-10 h-10" />
            </div>
            <h1 className="text-3xl font-bold text-white font-display uppercase tracking-wider">SmartAttend</h1>
            <p className="text-[#94a3b8] text-center mt-2">Precision Geofencing Attendance</p>
          </div>

          <div className="space-y-4">
            <button 
              onClick={() => login('julius@demo.com')}
              className="w-full py-4 px-6 bg-[#0d9488] text-white rounded-2xl font-semibold hover:bg-[#14b8a6] transition-all flex items-center justify-between group shadow-lg shadow-teal-500/10"
            >
              <div className="flex items-center gap-3">
                <GraduationCap className="w-5 h-5" />
                <span>Login as Student</span>
              </div>
              <ChevronRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </button>
            <button 
              onClick={() => login('dr.thomas@demo.com')}
              className="w-full py-4 px-6 bg-white/5 border border-white/10 text-white rounded-2xl font-semibold hover:bg-white/10 transition-all flex items-center justify-between group"
            >
              <div className="flex items-center gap-3">
                <Users className="w-5 h-5" />
                <span>Login as Lecturer</span>
              </div>
              <ChevronRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </button>
            <button 
              onClick={() => login('admin@demo.com')}
              className="w-full py-4 px-6 bg-white/5 border border-white/10 text-white rounded-2xl font-semibold hover:bg-white/10 transition-all flex items-center justify-between group"
            >
              <div className="flex items-center gap-3">
                <ShieldCheck className="w-5 h-5" />
                <span>Login as Admin</span>
              </div>
              <ChevronRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex font-sans">
      {/* Sidebar */}
      <aside className="w-64 bg-[#161d2e] border-r border-white/5 flex flex-col hidden md:flex fixed h-full z-50">
        <div className="p-6 border-b border-white/5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-[#0f766e] to-[#14b8a6] rounded-xl flex items-center justify-center shadow-md shadow-teal-500/10">
              <MapPin className="text-white w-6 h-6" />
            </div>
            <span className="font-bold text-xl text-white font-display uppercase tracking-tight">SmartAttend</span>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-2">
          {user.role === 'student' && (
            <>
              <SidebarItem icon={<LayoutDashboard />} label="Dashboard" active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')} />
              <SidebarItem icon={<Calendar />} label="My Schedule" active={activeTab === 'schedule'} onClick={() => setActiveTab('schedule')} />
            </>
          )}
          {user.role === 'lecturer' && (
            <>
              <SidebarItem icon={<BarChart3 />} label="Dashboard" active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')} />
              <SidebarItem icon={<MapIcon />} label="My Classes" active={activeTab === 'classes'} onClick={() => setActiveTab('classes')} />
              <SidebarItem icon={<FileText />} label="Reports" active={activeTab === 'reports'} onClick={() => setActiveTab('reports')} />
              <SidebarItem icon={<Users />} label="Students" active={activeTab === 'students'} onClick={() => setActiveTab('students')} />
            </>
          )}
          {user.role === 'admin' && (
            <>
              <SidebarItem icon={<BarChart3 />} label="Analytics" active={activeTab === 'analytics'} onClick={() => setActiveTab('analytics')} />
              <SidebarItem icon={<Users />} label="Users" active={activeTab === 'users'} onClick={() => setActiveTab('users')} />
              <SidebarItem icon={<Settings />} label="Settings" active={activeTab === 'settings'} onClick={() => setActiveTab('settings')} />
            </>
          )}
        </nav>

        <div className="p-4 border-t border-white/5">
          <div className="flex items-center gap-3 p-3 rounded-2xl bg-white/5 mb-4">
            <div className="w-10 h-10 bg-[#0d9488]/20 rounded-xl flex items-center justify-center text-[#14b8a6] font-bold font-display uppercase">
              {user.name.substring(0, 2)}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-white truncate">{user.name}</p>
              <p className="text-xs text-[#94a3b8] capitalize">{user.role}</p>
            </div>
          </div>
          <button 
            onClick={() => setUser(null)}
            className="w-full flex items-center gap-3 p-3 text-[#94a3b8] hover:text-red-400 hover:bg-red-400/10 rounded-2xl transition-all"
          >
            <LogOut className="w-5 h-5" />
            <span className="font-medium">Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 ml-64 overflow-y-auto p-4 md:p-8">
        <header className="flex justify-between items-center mb-8">
          <div>
            <h2 className="text-2xl font-bold text-white font-display">
              Good morning, {user.name.split(' ')[1] || user.name} 👋
            </h2>
            <p className="text-[#94a3b8]">{format(new Date(), 'EEEE, MMMM do, yyyy')}</p>
          </div>
          {user.role === 'lecturer' && (
            <button 
              onClick={() => setShowAddClassModal(true)}
              className="px-6 py-3 bg-gradient-to-r from-[#0f766e] to-[#0d9488] text-white rounded-xl font-bold font-display flex items-center gap-2 hover:opacity-90 transition-all shadow-lg shadow-teal-500/10"
            >
              <Plus className="w-5 h-5" />
              New Class
            </button>
          )}
        </header>

        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
          >
            {user.role === 'student' && activeTab === 'dashboard' && (
              <StudentDashboard 
                activeClasses={activeClasses} 
                stats={stats} 
                onMarkAttendance={markAttendance}
                location={location}
              />
            )}
            {user.role === 'lecturer' && activeTab === 'dashboard' && (
              <LecturerDashboard 
                sessions={lecturerSessions}
                classes={lecturerClasses}
                recentRecords={recentRecords}
                stats={stats}
                onStartSession={startSession}
                onStopSession={stopSession}
                selectedSessionId={selectedSessionId}
                onSelectSession={setSelectedSessionId}
                attendanceRecords={attendanceRecords}
              />
            )}
            {user.role === 'admin' && activeTab === 'analytics' && (
              <AdminDashboard />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Add Class Modal */}
      {showAddClassModal && (
        <div className="fixed inset-0 bg-black/70 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
          <motion.div 
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-[#1e2740] border border-white/10 rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl"
          >
            <div className="p-6 border-b border-white/5 flex justify-between items-center">
              <h3 className="text-xl font-bold text-white font-display">🏫 Create New Class</h3>
              <button onClick={() => setShowAddClassModal(false)} className="text-[#94a3b8] hover:text-white">
                <X className="w-6 h-6" />
              </button>
            </div>
            <form onSubmit={addClass} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <FormGroup label="Class Name" name="name" placeholder="e.g. Data Structures" required />
                <FormGroup label="Course Code" name="course_code" placeholder="e.g. CS201" required />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <FormGroup label="Latitude" name="latitude" type="number" step="0.0000001" placeholder="-6.8167" required />
                <FormGroup label="Longitude" name="longitude" type="number" step="0.0000001" placeholder="39.2833" required />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <FormGroup label="Building" name="building" placeholder="e.g. Building B" />
                <FormGroup label="Room Number" name="room" placeholder="e.g. Lab 2" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <FormGroup label="Radius (meters)" name="radius" type="number" defaultValue="20" required />
                <FormGroup label="Schedule" name="schedule" placeholder="Mon/Wed 9:00 AM" />
              </div>
              <button type="submit" className="w-full py-4 bg-[#0d9488] text-white rounded-2xl font-bold font-display hover:bg-[#14b8a6] transition-all shadow-lg shadow-teal-500/10">
                Create Class
              </button>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
}

function SidebarItem({ icon, label, active, onClick }: { icon: React.ReactNode; label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "w-full flex items-center gap-3 p-3 rounded-xl transition-all font-medium text-sm",
        active 
          ? "bg-[#0d9488]/10 text-[#14b8a6]" 
          : "text-[#94a3b8] hover:bg-white/5 hover:text-white"
      )}
    >
      <span className={cn("transition-colors", active ? "text-[#14b8a6]" : "text-[#94a3b8]")}>{icon}</span>
      <span>{label}</span>
    </button>
  );
}

function FormGroup({ label, ...props }: any) {
  return (
    <div className="space-y-2">
      <label className="text-xs font-bold text-[#94a3b8] uppercase tracking-wider">{label}</label>
      <input 
        {...props}
        className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white text-sm focus:border-[#0d9488] focus:ring-1 focus:ring-[#0d9488] outline-none transition-all"
      />
    </div>
  );
}

function StudentDashboard({ activeClasses, stats, onMarkAttendance, location }: any) {
  return (
    <div className="space-y-8">
      <section>
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-bold text-white flex items-center gap-2 font-display uppercase tracking-wider">
            <CheckCircle2 className="text-[#14b8a6] w-5 h-5" />
            Active Classes
          </h3>
          <span className="text-[10px] font-bold text-[#14b8a6] bg-[#14b8a6]/10 px-3 py-1 rounded-full uppercase tracking-widest border border-[#14b8a6]/20">
            Live Now
          </span>
        </div>
        
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {activeClasses.length > 0 ? activeClasses.map((cls: any) => (
            <div key={cls.session_id} className="glass-card p-6 glass-card-hover group">
              <div className="flex justify-between items-start mb-6">
                <div>
                  <h4 className="text-xl font-bold text-white group-hover:text-[#14b8a6] transition-colors">{cls.course_name}</h4>
                  <p className="text-[#94a3b8] font-medium text-sm mt-1">{cls.course_code} • {cls.building} {cls.room_number}</p>
                </div>
                <div className="p-3 bg-white/5 rounded-2xl">
                  <MapPin className="text-[#94a3b8] w-6 h-6" />
                </div>
              </div>
              
              <div className="flex items-center gap-4 mb-8">
                <div className="flex items-center gap-2 text-xs text-[#94a3b8] bg-white/5 px-3 py-2 rounded-xl">
                  <Clock className="w-4 h-4 text-[#14b8a6]" />
                  {cls.schedule || 'Ongoing'}
                </div>
                <div className="flex items-center gap-2 text-xs text-[#94a3b8] bg-white/5 px-3 py-2 rounded-xl">
                  <Users className="w-4 h-4 text-[#14b8a6]" />
                  {cls.lecturer_name}
                </div>
              </div>

              <div className="bg-black/20 rounded-2xl p-4 mb-6 text-center border border-white/5">
                <p className="text-[10px] text-[#94a3b8] uppercase tracking-[0.2em] mb-1">Verification Code</p>
                <p className="text-3xl font-bold text-[#f59e0b] font-display tracking-[0.3em]">{cls.verification_code}</p>
              </div>

              <button 
                onClick={() => onMarkAttendance(cls.session_id)}
                disabled={!location}
                className={cn(
                  "w-full py-4 rounded-2xl font-bold font-display transition-all flex items-center justify-center gap-2 shadow-lg",
                  location 
                    ? "bg-[#0d9488] text-white hover:bg-[#14b8a6] shadow-teal-500/10" 
                    : "bg-white/5 text-[#94a3b8] cursor-not-allowed border border-white/5"
                )}
              >
                <MapPin className="w-5 h-5" />
                Mark Attendance
              </button>
            </div>
          )) : (
            <div className="col-span-2 glass-card p-16 flex flex-col items-center justify-center text-center border-dashed">
              <div className="w-20 h-20 bg-white/5 rounded-full flex items-center justify-center mb-6">
                <Calendar className="text-[#94a3b8]/30 w-10 h-10" />
              </div>
              <p className="text-[#94a3b8] font-medium">No active classes scheduled for this time.</p>
            </div>
          )}
        </div>
      </section>

      {/* Stats Section */}
      <section>
        <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2 font-display uppercase tracking-wider">
          <BarChart3 className="text-[#f59e0b] w-5 h-5" />
          Attendance Overview
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {stats?.map((stat: StudentStat) => (
            <div key={stat.name} className="glass-card p-6">
              <p className="text-xs font-bold text-[#94a3b8] mb-1 uppercase tracking-wider">{stat.name}</p>
              <div className="flex items-end justify-between">
                <h5 className="text-3xl font-bold text-white font-display">{stat.attended} <span className="text-sm font-normal text-[#94a3b8]">/ 12</span></h5>
                <div className="text-[#14b8a6] text-xs font-bold bg-[#14b8a6]/10 px-2 py-1 rounded-lg border border-[#14b8a6]/20">
                  {Math.round((stat.attended / 12) * 100)}%
                </div>
              </div>
              <div className="mt-6 h-2 bg-white/5 rounded-full overflow-hidden">
                <motion.div 
                  initial={{ width: 0 }}
                  animate={{ width: `${(stat.attended / 12) * 100}%` }}
                  className="h-full progress-bar-gradient rounded-full"
                />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function LecturerDashboard({ 
  sessions, 
  classes, 
  recentRecords, 
  stats, 
  onStartSession, 
  onStopSession,
  selectedSessionId,
  onSelectSession,
  attendanceRecords
}: any) {
  return (
    <div className="space-y-8">
      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatCard label="Total Classes" value={stats?.totalClasses || 0} sub="Registered classrooms" icon="🏫" color="teal" />
        <StatCard label="Total Students" value={stats?.totalStudents || 0} sub="Enrolled across all" icon="👥" color="amber" />
        <StatCard label="Active Sessions" value={sessions.length} sub="Running right now" icon="🟢" color="blue" />
        <StatCard label="Total Sessions" value={stats?.totalSessions || 0} sub="All time sessions" icon="📋" color="purple" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Active Sessions */}
        <div className="glass-card">
          <div className="p-6 border-b border-white/5">
            <h3 className="text-lg font-bold text-white font-display uppercase tracking-wider flex items-center gap-2">
              <span className="w-2 h-2 bg-[#14b8a6] rounded-full animate-pulse" />
              Active Sessions
            </h3>
          </div>
          <div className="p-6 space-y-4">
            {sessions.length > 0 ? sessions.map((s: any) => (
              <div key={s.id} className={cn(
                "p-6 rounded-2xl border transition-all cursor-pointer",
                selectedSessionId === s.id 
                  ? "bg-[#14b8a6]/5 border-[#14b8a6]/30" 
                  : "bg-white/5 border-white/5 hover:border-white/10"
              )} onClick={() => onSelectSession(s.id)}>
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <div className="text-lg font-bold text-white font-display">{s.class_name}</div>
                    <div className="text-xs text-[#94a3b8] mt-1">{s.course_code} • Started {format(parseISO(s.started_at), 'h:mm a')}</div>
                  </div>
                  <div className="bg-black/30 rounded-lg p-2 text-center border border-white/5 min-w-[80px]">
                    <div className="text-[8px] text-[#94a3b8] uppercase tracking-widest mb-0.5">Code</div>
                    <div className="text-xl font-bold text-[#f59e0b] font-display tracking-widest">{s.verification_code}</div>
                  </div>
                </div>
                <div className="h-2 bg-white/5 rounded-full overflow-hidden mb-4">
                  <div className="h-full progress-bar-gradient" style={{ width: `${Math.min(100, (s.present / 5) * 100)}%` }} />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#14b8a6] flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 bg-[#14b8a6] rounded-full" />
                    {s.present} present
                  </span>
                  <button 
                    onClick={(e) => { e.stopPropagation(); onStopSession(s.id); }}
                    className="px-4 py-2 bg-red-400/10 text-red-400 rounded-lg text-xs font-bold hover:bg-red-400/20 transition-all border border-red-400/20"
                  >
                    Stop Session
                  </button>
                </div>
              </div>
            )) : (
              <div className="text-center py-12 text-[#94a3b8]">
                <div className="text-3xl mb-4">⏸️</div>
                <p className="text-sm">No active sessions.<br />Start one below!</p>
              </div>
            )}
          </div>
        </div>

        {/* Start New Session */}
        <div className="glass-card">
          <div className="p-6 border-b border-white/5">
            <h3 className="text-lg font-bold text-white font-display uppercase tracking-wider flex items-center gap-2">
              <Play className="w-4 h-4 text-[#14b8a6]" />
              Start New Session
            </h3>
          </div>
          <div className="p-6">
            {classes.length > 0 ? (
              <form onSubmit={(e) => {
                e.preventDefault();
                const classId = (e.currentTarget.elements.namedItem('class_id') as HTMLSelectElement).value;
                onStartSession(classId);
              }}>
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-[#94a3b8] uppercase tracking-wider">Select Class</label>
                    <select name="class_id" className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white text-sm outline-none focus:border-[#0d9488]">
                      {classes.map((c: any) => (
                        <option key={c.id} value={c.id} className="bg-[#1e2740]">{c.course_code} — {c.name}</option>
                      ))}
                    </select>
                  </div>
                  <button type="submit" className="w-full py-4 bg-[#0d9488] text-white rounded-2xl font-bold font-display hover:bg-[#14b8a6] transition-all flex items-center justify-center gap-2 shadow-lg shadow-teal-500/10">
                    <Play className="w-4 h-4 fill-current" />
                    Start Attendance Session
                  </button>
                  <div className="p-4 bg-[#f59e0b]/5 border border-[#f59e0b]/20 rounded-xl flex gap-3">
                    <AlertCircle className="w-5 h-5 text-[#f59e0b] shrink-0" />
                    <p className="text-xs text-[#f59e0b]/80 leading-relaxed">
                      A 6-digit verification code will be generated automatically. Display it on your projector screen for students to enter.
                    </p>
                  </div>
                </div>
              </form>
            ) : (
              <div className="text-center py-12 text-[#94a3b8]">
                <div className="text-3xl mb-4">🏫</div>
                <p className="text-sm">No classes yet.<br />Create a class first!</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recent Check-ins */}
      <div className="glass-card overflow-hidden">
        <div className="p-6 border-b border-white/5 flex justify-between items-center">
          <h3 className="text-lg font-bold text-white font-display uppercase tracking-wider flex items-center gap-2">
            <History className="w-5 h-5 text-[#f59e0b]" />
            Recent Check-ins
          </h3>
          <button className="text-xs font-bold text-[#94a3b8] hover:text-white transition-colors px-3 py-1.5 bg-white/5 rounded-lg border border-white/5">
            View All
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-white/5">
              <tr>
                <th className="px-6 py-4 text-[10px] font-bold text-[#94a3b8] uppercase tracking-[0.1em]">Student</th>
                <th className="px-6 py-4 text-[10px] font-bold text-[#94a3b8] uppercase tracking-[0.1em]">Class</th>
                <th className="px-6 py-4 text-[10px] font-bold text-[#94a3b8] uppercase tracking-[0.1em]">Time</th>
                <th className="px-6 py-4 text-[10px] font-bold text-[#94a3b8] uppercase tracking-[0.1em]">Method</th>
                <th className="px-6 py-4 text-[10px] font-bold text-[#94a3b8] uppercase tracking-[0.1em]">Distance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {recentRecords.length > 0 ? recentRecords.map((r: any) => (
                <tr key={r.id} className="hover:bg-white/5 transition-colors group">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-[#14b8a6]/10 rounded-lg flex items-center justify-center text-[#14b8a6] text-[10px] font-bold font-display uppercase">
                        {r.student_name.substring(0, 2)}
                      </div>
                      <div>
                        <div className="text-sm font-bold text-white group-hover:text-[#14b8a6] transition-colors">{r.student_name}</div>
                        <div className="text-[10px] text-[#94a3b8] uppercase tracking-wider">{r.student_id}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="text-sm font-medium text-white">{r.class_name}</div>
                    <div className="text-[10px] text-[#94a3b8] uppercase tracking-wider">{r.course_code}</div>
                  </td>
                  <td className="px-6 py-4 text-xs text-[#94a3b8]">
                    {format(parseISO(r.timestamp), 'MMM d, h:mm a')}
                  </td>
                  <td className="px-6 py-4">
                    <span className={cn(
                      "px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider border",
                      r.method === 'automatic' 
                        ? "bg-[#14b8a6]/10 text-[#14b8a6] border-[#14b8a6]/20" 
                        : "bg-[#f59e0b]/10 text-[#f59e0b] border-[#f59e0b]/20"
                    )}>
                      {r.method === 'automatic' ? '🛰 Auto' : '✋ Manual'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-xs text-[#94a3b8] font-mono">
                    {r.distance_meters?.toFixed(1)}m
                  </td>
                </tr>
              )) : (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-[#94a3b8] text-sm">
                    No records yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, sub, icon, color }: any) {
  const colors: any = {
    teal: "bg-[#0d9488]/15 text-[#14b8a6]",
    amber: "bg-[#f59e0b]/15 text-[#f59e0b]",
    blue: "bg-[#3b82f6]/15 text-[#3b82f6]",
    purple: "bg-[#8b5cf6]/15 text-[#8b5cf6]"
  };

  return (
    <div className="glass-card p-6">
      <div className="flex items-center justify-between mb-4">
        <p className="text-[10px] font-bold text-[#94a3b8] uppercase tracking-widest">{label}</p>
        <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center text-xl shadow-inner", colors[color])}>
          {icon}
        </div>
      </div>
      <h4 className="text-3xl font-bold text-white font-display mb-1">{value}</h4>
      <p className="text-[10px] text-[#94a3b8] uppercase tracking-wider">{sub}</p>
    </div>
  );
}

function AdminDashboard() {
  const data = [
    { name: 'Mon', attendance: 85 },
    { name: 'Tue', attendance: 92 },
    { name: 'Wed', attendance: 78 },
    { name: 'Thu', attendance: 95 },
    { name: 'Fri', attendance: 88 },
  ];

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatCard label="Total Students" value="12,450" sub="Across all departments" icon="👥" color="teal" />
        <StatCard label="Active Classes" value="142" sub="Currently running" icon="🏫" color="amber" />
        <StatCard label="Avg. Attendance" value="88.4%" sub="System wide" icon="📈" color="blue" />
        <StatCard label="Proxy Alerts" value="12" sub="Flagged today" icon="🚨" color="purple" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="glass-card p-6">
          <h3 className="text-lg font-bold text-white mb-8 font-display uppercase tracking-wider">Weekly Attendance Trend</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 10 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 10 }} />
                <Tooltip 
                  cursor={{ fill: 'rgba(255,255,255,0.02)' }}
                  contentStyle={{ backgroundColor: '#1e2740', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.5)' }}
                />
                <Bar dataKey="attendance" radius={[4, 4, 0, 0]}>
                  {data.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.attendance > 90 ? '#14b8a6' : '#6366f1'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card p-6">
          <h3 className="text-lg font-bold text-white mb-8 font-display uppercase tracking-wider">Recent Audit Logs</h3>
          <div className="space-y-4">
            <AuditItem user="Dr. Smith" action="Manually marked John Doe present" time="2 mins ago" />
            <AuditItem user="System" action="Geofence updated for Room 302" time="1 hour ago" />
            <AuditItem user="Admin" action="Bulk uploaded 50 students to CS101" time="3 hours ago" />
            <AuditItem user="Prof. Jones" action="Started session for Calculus II" time="5 hours ago" />
          </div>
        </div>
      </div>
    </div>
  );
}

function AuditItem({ user, action, time }: any) {
  return (
    <div className="flex items-start gap-3 p-3 rounded-2xl hover:bg-white/5 transition-colors group">
      <div className="w-8 h-8 bg-white/5 rounded-lg flex items-center justify-center text-[#94a3b8] text-[10px] font-bold font-display uppercase group-hover:bg-[#14b8a6]/10 group-hover:text-[#14b8a6] transition-colors">
        {user[0]}
      </div>
      <div className="flex-1">
        <p className="text-sm text-[#e2e8f0]"><span className="font-bold text-white">{user}</span> {action}</p>
        <p className="text-[10px] text-[#94a3b8] mt-1 uppercase tracking-wider">{time}</p>
      </div>
    </div>
  );
}
