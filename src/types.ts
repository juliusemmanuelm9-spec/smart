export type Role = 'student' | 'lecturer' | 'admin';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  student_id?: string;
  department?: string;
}

export interface Course {
  id: string;
  name: string;
  code: string;
}

export interface ClassSession {
  id: string;
  name: string;
  course_code: string;
  course_name?: string;
  lecturer_id: string;
  lecturer_name?: string;
  lat: number;
  lng: number;
  radius: number;
  building?: string;
  room_number?: string;
  schedule?: string;
  session_id?: string;
  verification_code?: string;
}

export interface AttendanceSession {
  id: string;
  class_id: string;
  class_name: string;
  course_code: string;
  verification_code: string;
  is_active: number;
  started_at: string;
  present: number;
}

export interface AttendanceRecord {
  id: string;
  session_id: string;
  student_id: string;
  student_name: string;
  timestamp: string;
  status: string;
  class_name?: string;
  course_code?: string;
  method?: string;
  distance_meters?: number;
}

export interface StudentStat {
  name: string;
  attended: number;
}
