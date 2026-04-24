/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, createContext, useContext } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Link, useNavigate, useParams } from 'react-router-dom';
import { initializeApp } from 'firebase/app';
import { 
  onAuthStateChanged, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword,
  signOut, 
  User,
  getAuth
} from 'firebase/auth';
import { doc, getDoc, setDoc, collection, onSnapshot, query, where, addDoc, updateDoc, getDocs, deleteDoc, getDocFromServer } from 'firebase/firestore';
import { auth, db, firebaseConfig } from './firebase';
import { Toaster, toast } from 'sonner';
import { 
  LayoutDashboard, 
  Users, 
  Calendar, 
  FileText, 
  CreditCard, 
  LogOut, 
  Plus, 
  Clock, 
  CheckCircle, 
  XCircle, 
  Search,
  Stethoscope,
  UserPlus,
  History,
  Activity,
  Menu,
  X,
  Trash2,
  ShieldCheck
} from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { format } from 'date-fns';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Utility for Tailwind classes
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Contexts ---
interface AuthContextType {
  user: User | null;
  profile: any | null;
  loading: boolean;
  isAdmin: boolean;
  isDoctor: boolean;
  isPatient: boolean;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  profile: null,
  loading: true,
  isAdmin: false,
  isDoctor: false,
  isPatient: false,
});

const useAuth = () => useContext(AuthContext);

// --- Components ---

const Button = React.forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger', size?: 'sm' | 'md' | 'lg' }>(
  ({ className, variant = 'primary', size = 'md', ...props }, ref) => {
    const variants = {
      primary: 'bg-blue-600 text-white hover:bg-blue-700',
      secondary: 'bg-slate-800 text-white hover:bg-slate-900',
      outline: 'border border-slate-200 bg-transparent hover:bg-slate-50 text-slate-900',
      ghost: 'bg-transparent hover:bg-slate-100 text-slate-600',
      danger: 'bg-red-600 text-white hover:bg-red-700',
    };
    const sizes = {
      sm: 'px-3 py-1.5 text-xs',
      md: 'px-4 py-2 text-sm',
      lg: 'px-6 py-3 text-base',
    };
    return (
      <button
        ref={ref}
        className={cn(
          'inline-flex items-center justify-center rounded-lg font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none',
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      />
    );
  }
);

const Card = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <div className={cn('bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden', className)}>
    {children}
  </div>
);

const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      'flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm ring-offset-white file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
      className
    )}
    {...props}
  />
));

const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      'flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm ring-offset-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
      className
    )}
    {...props}
  >
    {children}
  </select>
));

// --- Layout ---

const Layout = ({ children }: { children: React.ReactNode }) => {
  const { user, profile, isAdmin, isDoctor, isPatient } = useAuth();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const navItems = [
    { label: 'Dashboard', path: '/', icon: LayoutDashboard, show: true },
    { label: 'Appointments', path: '/appointments', icon: Calendar, show: true },
    { label: 'Patients', path: '/patients', icon: Users, show: isAdmin || isDoctor },
    { label: 'Doctors', path: '/doctors', icon: Stethoscope, show: isAdmin },
    { label: 'Billing', path: '/billing', icon: CreditCard, show: isAdmin || isPatient },
    { label: 'Medical History', path: '/history', icon: History, show: true },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* Sidebar */}
      <aside className={cn(
        "fixed inset-y-0 left-0 z-50 w-64 bg-slate-900 text-white transform transition-transform duration-200 ease-in-out md:relative md:translate-x-0",
        isMobileMenuOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <div className="p-6 flex items-center gap-3">
          <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center">
            <Activity className="text-white w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold tracking-tight">MediCare</h1>
        </div>

        <nav className="mt-6 px-4 space-y-1">
          {navItems.filter(item => item.show).map((item) => (
            <Link
              key={item.path}
              to={item.path}
              onClick={() => setIsMobileMenuOpen(false)}
              className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-slate-800 transition-colors text-slate-300 hover:text-white"
            >
              <item.icon className="w-5 h-5" />
              <span className="font-medium">{item.label}</span>
            </Link>
          ))}
        </nav>

        <div className="absolute bottom-0 w-full p-4 border-t border-slate-800">
          <div className="flex items-center gap-3 px-4 py-3 mb-2">
            <div className="w-8 h-8 rounded-full bg-blue-500 flex items-center justify-center text-xs font-bold">
              {user?.displayName?.[0] || 'U'}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{user?.displayName}</p>
              <p className="text-xs text-slate-400 truncate capitalize">{profile?.role}</p>
            </div>
          </div>
          <button
            onClick={() => signOut(auth)}
            className="flex items-center gap-3 w-full px-4 py-3 rounded-lg hover:bg-red-900/20 text-red-400 hover:text-red-300 transition-colors"
          >
            <LogOut className="w-5 h-5" />
            <span className="font-medium">Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-6 md:px-8">
          <button
            onClick={() => setIsMobileMenuOpen(true)}
            className="md:hidden p-2 text-slate-600"
          >
            <Menu className="w-6 h-6" />
          </button>
          <div className="flex-1 md:flex-none">
            <h2 className="text-lg font-semibold text-slate-900">Hospital Management System</h2>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-sm text-slate-500 hidden sm:inline">
              {format(new Date(), 'EEEE, MMMM do')}
            </span>
          </div>
        </header>

        <div className="p-6 md:p-8 overflow-y-auto">
          {children}
        </div>
      </main>

      {/* Mobile Overlay */}
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 bg-slate-900/50 z-40 md:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}
    </div>
  );
};

// --- Pages ---

const Login = () => {
  const [isRegistering, setIsRegistering] = useState(false);
  const [role, setRole] = useState<'patient' | 'doctor' | 'admin'>('patient');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await signInWithEmailAndPassword(auth, email, password);
      toast.success('Logged in successfully');
      navigate('/');
    } catch (error: any) {
      console.error(error);
      if (error.code === 'auth/operation-not-allowed') {
        toast.error('Email/Password login is not enabled in your Firebase project. Please enable it in the Firebase Console.');
      } else {
        toast.error(error.message || 'Failed to login');
      }
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (role === 'admin' && email !== "sukhpreetsingh.singh1010@gmail.com") {
      toast.error('Only authorized personnel can register as admin.');
      return;
    }

    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;
      
      // Create profile based on selected role
      const targetCol = role === 'admin' ? 'admins' : role === 'doctor' ? 'doctors' : 'patients';
      
      await setDoc(doc(db, targetCol, user.uid), {
        uid: user.uid,
        name: name,
        email: email,
        role: role,
        createdAt: new Date().toISOString()
      });

      toast.success(`${role.charAt(0).toUpperCase() + role.slice(1)} account created successfully`);
      setIsRegistering(false);
    } catch (error: any) {
      console.error(error);
      if (error.code === 'auth/operation-not-allowed') {
        toast.error('Email/Password registration is not enabled in your Firebase project. Please enable it in the Firebase Console.');
      } else {
        toast.error(error.message || 'Failed to register');
      }
    }
  };

  const roleConfig = {
    patient: {
      title: 'Patient Portal',
      description: 'Manage your records and appointments.',
      icon: <Activity className="text-white w-10 h-10" />,
      color: 'bg-blue-600',
      shadow: 'shadow-blue-200'
    },
    doctor: {
      title: 'Doctor Portal',
      description: 'Access patient records and manage treatments.',
      icon: <Stethoscope className="text-white w-10 h-10" />,
      color: 'bg-emerald-600',
      shadow: 'shadow-emerald-200'
    },
    admin: {
      title: 'Admin Portal',
      description: 'Hospital administration and system management.',
      icon: <ShieldCheck className="text-white w-10 h-10" />,
      color: 'bg-slate-800',
      shadow: 'shadow-slate-300'
    }
  };

  const currentConfig = roleConfig[role];

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <Card className="max-w-md w-full p-8">
        <div className={cn(
          "w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-lg transition-all duration-300",
          currentConfig.color,
          currentConfig.shadow
        )}>
          {currentConfig.icon}
        </div>
        
        <div className="flex gap-2 mb-8 p-1 bg-slate-100 rounded-lg">
          {(['patient', 'doctor', 'admin'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => {
                setRole(r);
                if (r === 'admin') setIsRegistering(false);
              }}
              className={cn(
                "flex-1 py-2 text-xs font-bold uppercase tracking-wider rounded-md transition-all",
                role === r ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
              )}
            >
              {r}
            </button>
          ))}
        </div>

        <h1 className="text-2xl font-bold text-slate-900 mb-2 text-center">
          {isRegistering ? `Register as ${role}` : currentConfig.title}
        </h1>
        <p className="text-slate-500 mb-8 text-center">
          {isRegistering ? `Join MediCare as a ${role}.` : currentConfig.description}
        </p>

        <form onSubmit={isRegistering ? handleRegister : handleLogin} className="space-y-4">
          {isRegistering && (
            <div>
              <label className="block text-sm font-medium mb-1">Full Name</label>
              <Input 
                placeholder={role === 'doctor' ? 'Dr. John Doe' : 'John Doe'} 
                required 
                value={name} 
                onChange={e => setName(e.target.value)} 
              />
            </div>
          )}
          <div>
            <label className="block text-sm font-medium mb-1">Email Address</label>
            <Input 
              type="email" 
              placeholder="email@example.com" 
              required 
              value={email} 
              onChange={e => setEmail(e.target.value)} 
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Password</label>
            <Input 
              type="password" 
              placeholder="••••••••" 
              required 
              value={password} 
              onChange={e => setPassword(e.target.value)} 
            />
          </div>
          <Button type="submit" className={cn("w-full py-6 text-lg", currentConfig.color)}>
            {isRegistering ? 'Sign Up' : 'Sign In'}
          </Button>
        </form>

        <div className="mt-6 text-center">
          {role !== 'admin' ? (
            <button 
              onClick={() => setIsRegistering(!isRegistering)}
              className="text-sm text-blue-600 hover:underline font-medium"
            >
              {isRegistering ? 'Already have an account? Sign In' : `Don't have an account? Sign Up as ${role}`}
            </button>
          ) : (
            <p className="text-xs text-slate-400">
              Admin registration is restricted to authorized personnel.
            </p>
          )}
        </div>
      </Card>
    </div>
  );
};

const Dashboard = () => {
  const { user, profile, isAdmin, isDoctor, isPatient } = useAuth();
  const [stats, setStats] = useState({ appointments: 0, patients: 0, doctors: 0, revenue: 0 });
  const [isResetting, setIsResetting] = useState(false);
  const [showConfirmReset, setShowConfirmReset] = useState(false);

  useEffect(() => {
    console.log('Dashboard State:', { isAdmin, isResetting, showConfirmReset, userEmail: user?.email });
  }, [isAdmin, isResetting, showConfirmReset, user]);

  const fetchStats = async () => {
    if (!isAdmin) return;
    const appts = await getDocs(collection(db, 'appointments'));
    const pats = await getDocs(collection(db, 'patients'));
    const docs = await getDocs(collection(db, 'doctors'));
    const bills = await getDocs(collection(db, 'bills'));
    
    setStats({
      appointments: appts.size,
      patients: pats.size,
      doctors: docs.size,
      revenue: bills.docs.reduce((acc, doc) => acc + (doc.data().amount || 0), 0)
    });
  };

  useEffect(() => {
    fetchStats();
  }, [isAdmin]);

  const handleResetSystem = async () => {
    console.log('handleResetSystem called', { showConfirmReset, isResetting });
    if (!showConfirmReset) {
      setShowConfirmReset(true);
      return;
    }

    setIsResetting(true);
    setShowConfirmReset(false);
    try {
      const collections = ['appointments', 'treatments', 'bills', 'patients', 'doctors', 'admins'];
      
      for (const colName of collections) {
        try {
          // Use a fresh query to ensure we get current data
          const snapshot = await getDocs(collection(db, colName));
          console.log(`Deleting ${snapshot.size} documents from ${colName}`);
          
          const deletePromises = snapshot.docs
            .filter(d => d.id !== user?.uid) // Don't delete current admin profile
            .map(async (d) => {
              try {
                await deleteDoc(doc(db, colName, d.id));
              } catch (err) {
                handleFirestoreError(err, OperationType.DELETE, `${colName}/${d.id}`);
              }
            });
          
          await Promise.all(deletePromises);
        } catch (err) {
          if (err instanceof Error && err.message.includes('Firestore Error')) throw err;
          handleFirestoreError(err, OperationType.LIST, colName);
        }
      }

      // Add a small delay to allow Firestore to propagate changes
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      toast.success('System reset successfully. All data except your account has been removed.');
      await fetchStats();
    } catch (error: any) {
      console.error('Reset Error:', error);
      let message = 'Failed to reset system';
      try {
        const errData = JSON.parse(error.message);
        if (errData.error.includes('insufficient permissions')) {
          message = `Permission Denied: You don't have permission to delete from ${errData.path || 'the database'}. Check your Firestore rules.`;
        } else {
          message = `Error: ${errData.error}`;
        }
      } catch (e) {
        message = error.message || message;
      }
      toast.error(message);
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Welcome back, {profile?.name || 'User'}</h1>
          <p className="text-slate-500">Here's what's happening today.</p>
        </div>
        {isAdmin && (
          <div className="flex gap-2">
            {showConfirmReset && (
              <Button 
                variant="ghost" 
                size="sm"
                onClick={() => setShowConfirmReset(false)}
                disabled={isResetting}
              >
                Cancel
              </Button>
            )}
            <Button 
              variant={showConfirmReset ? "danger" : "outline"}
              className={cn(
                !showConfirmReset && "text-red-600 border-red-200 hover:bg-red-50",
                "gap-2"
              )}
              onClick={handleResetSystem}
              disabled={isResetting}
            >
              <Trash2 className="w-4 h-4" />
              {isResetting ? 'Resetting...' : showConfirmReset ? 'Confirm Delete All' : 'Reset System'}
            </Button>
          </div>
        )}
      </div>

      {isAdmin && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <Card className="p-6">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-blue-100 text-blue-600 rounded-lg">
                <Calendar className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm text-slate-500">Appointments</p>
                <p className="text-2xl font-bold">{stats.appointments}</p>
              </div>
            </div>
          </Card>
          <Card className="p-6">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-green-100 text-green-600 rounded-lg">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm text-slate-500">Total Patients</p>
                <p className="text-2xl font-bold">{stats.patients}</p>
              </div>
            </div>
          </Card>
          <Card className="p-6">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-purple-100 text-purple-600 rounded-lg">
                <Stethoscope className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm text-slate-500">Doctors</p>
                <p className="text-2xl font-bold">{stats.doctors}</p>
              </div>
            </div>
          </Card>
          <Card className="p-6">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-amber-100 text-amber-600 rounded-lg">
                <CreditCard className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm text-slate-500">Revenue</p>
                <p className="text-2xl font-bold">${stats.revenue.toLocaleString()}</p>
              </div>
            </div>
          </Card>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <Card className="p-6">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-bold">Recent Appointments</h3>
            <Link to="/appointments" className="text-sm text-blue-600 hover:underline">View all</Link>
          </div>
          <div className="space-y-4">
            {/* Appointment list placeholder */}
            <p className="text-slate-500 text-sm italic">No recent appointments found.</p>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-bold">Quick Actions</h3>
          </div>
          <div className="grid grid-cols-2 gap-4">
            {isPatient && (
              <Link to="/appointments">
                <Button variant="outline" className="h-24 w-full flex-col gap-2">
                  <Calendar className="w-6 h-6" />
                  Book Appointment
                </Button>
              </Link>
            )}
            {isAdmin && (
              <Link to="/doctors">
                <Button variant="outline" className="h-24 w-full flex-col gap-2">
                  <UserPlus className="w-6 h-6" />
                  Add Doctor
                </Button>
              </Link>
            )}
            <Link to="/history">
              <Button variant="outline" className="h-24 w-full flex-col gap-2">
                <FileText className="w-6 h-6" />
                Medical Records
              </Button>
            </Link>
            <Link to="/billing">
              <Button variant="outline" className="h-24 w-full flex-col gap-2">
                <CreditCard className="w-6 h-6" />
                Payments
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
};

const Appointments = () => {
  const { user, profile, isAdmin, isDoctor, isPatient } = useAuth();
  const [appointments, setAppointments] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [isBooking, setIsBooking] = useState(false);
  const [patients, setPatients] = useState<any[]>([]);
  const [formData, setFormData] = useState({ doctorId: '', patientId: '', date: '', time: '', reason: '' });

  useEffect(() => {
    if (!user) return;

    let q = query(collection(db, 'appointments'));
    if (isPatient) q = query(collection(db, 'appointments'), where('patientId', '==', user.uid));
    if (isDoctor) q = query(collection(db, 'appointments'), where('doctorId', '==', user.uid));

    const unsubscribes: (() => void)[] = [];

    const unsubscribeAppts = onSnapshot(q, (snapshot) => {
      setAppointments(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });
    unsubscribes.push(unsubscribeAppts);

    if (isPatient || isAdmin) {
      const unsubscribeDoctors = onSnapshot(collection(db, 'doctors'), (snapshot) => {
        setDoctors(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      });
      unsubscribes.push(unsubscribeDoctors);
    }

    if (isAdmin) {
      const unsubscribePatients = onSnapshot(collection(db, 'patients'), (snapshot) => {
        setPatients(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      });
      unsubscribes.push(unsubscribePatients);
    }

    return () => {
      unsubscribes.forEach(unsub => unsub());
    };
  }, [user, isPatient, isDoctor, isAdmin]);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;

    const doctor = doctors.find(d => d.id === formData.doctorId);
    if (!doctor) return;

    let targetPatientId = user.uid;
    let targetPatientName = profile.name;

    if (isAdmin && formData.patientId) {
      const patient = patients.find(p => p.uid === formData.patientId);
      if (patient) {
        targetPatientId = patient.uid;
        targetPatientName = patient.name;
      }
    }

    try {
      // Check for conflicts
      const conflictQuery = query(
        collection(db, 'appointments'),
        where('doctorId', '==', doctor.uid),
        where('date', '==', formData.date),
        where('time', '==', formData.time),
        where('status', 'in', ['pending', 'confirmed'])
      );
      const conflictSnap = await getDocs(conflictQuery);
      if (!conflictSnap.empty) {
        toast.error('This doctor already has an appointment at this time.');
        return;
      }

      await addDoc(collection(db, 'appointments'), {
        patientId: targetPatientId,
        patientName: targetPatientName,
        doctorId: doctor.uid,
        doctorName: doctor.name,
        date: formData.date,
        time: formData.time,
        reason: formData.reason,
        status: 'pending',
        createdAt: new Date().toISOString()
      });
      toast.success('Appointment booked successfully');
      setIsBooking(false);
      setFormData({ doctorId: '', patientId: '', date: '', time: '', reason: '' });
    } catch (error) {
      console.error(error);
      toast.error('Failed to book appointment');
    }
  };

  const updateStatus = async (id: string, status: string) => {
    try {
      await updateDoc(doc(db, 'appointments', id), { status });
      toast.success(`Appointment ${status}`);
    } catch (error) {
      console.error(error);
      toast.error('Failed to update status');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Appointments</h1>
          <p className="text-slate-500">Manage your medical visits.</p>
        </div>
        {(isPatient || isAdmin) && (
          <Button onClick={() => setIsBooking(true)} className="gap-2">
            <Plus className="w-4 h-4" />
            Book New
          </Button>
        )}
      </div>

      {isBooking && (
        <Card className="p-6">
          <h3 className="text-lg font-bold mb-4">Book an Appointment</h3>
          <form onSubmit={handleBook} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {isAdmin && (
              <div>
                <label className="block text-sm font-medium mb-1">Select Patient</label>
                <Select 
                  required 
                  value={formData.patientId} 
                  onChange={e => setFormData({...formData, patientId: e.target.value})}
                >
                  <option value="">Choose a patient</option>
                  {patients.map(p => (
                    <option key={p.id} value={p.uid}>{p.name}</option>
                  ))}
                </Select>
              </div>
            )}
            <div>
              <label className="block text-sm font-medium mb-1">Select Doctor</label>
              <Select 
                required 
                value={formData.doctorId} 
                onChange={e => setFormData({...formData, doctorId: e.target.value})}
              >
                <option value="">Choose a doctor</option>
                {doctors.map(d => (
                  <option key={d.id} value={d.id}>{d.name} ({d.specialization})</option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Date</label>
              <Input 
                type="date" 
                required 
                value={formData.date}
                onChange={e => setFormData({...formData, date: e.target.value})}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Time</label>
              <Input 
                type="time" 
                required 
                value={formData.time}
                onChange={e => setFormData({...formData, time: e.target.value})}
              />
            </div>
            <div className="lg:col-span-4">
              <label className="block text-sm font-medium mb-1">Reason for Appointment</label>
              <textarea
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                placeholder="e.g. Regular checkup, Fever, Consultation..."
                required
                value={formData.reason}
                onChange={e => setFormData({...formData, reason: e.target.value})}
              />
            </div>
            <div className="lg:col-span-4 flex justify-end gap-3 mt-2">
              <Button type="button" variant="outline" onClick={() => setIsBooking(false)}>Cancel</Button>
              <Button type="submit">Confirm Booking</Button>
            </div>
          </form>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4">
        {appointments.length === 0 ? (
          <Card className="p-12 text-center">
            <Calendar className="w-12 h-12 text-slate-300 mx-auto mb-4" />
            <p className="text-slate-500">No appointments found.</p>
          </Card>
        ) : (
          appointments.map((appt) => (
            <Card key={appt.id} className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className={cn(
                  "w-12 h-12 rounded-full flex items-center justify-center",
                  appt.status === 'confirmed' ? "bg-green-100 text-green-600" :
                  appt.status === 'pending' ? "bg-amber-100 text-amber-600" :
                  appt.status === 'completed' ? "bg-blue-100 text-blue-600" :
                  "bg-red-100 text-red-600"
                )}>
                  {appt.status === 'confirmed' ? <CheckCircle className="w-6 h-6" /> :
                   appt.status === 'pending' ? <Clock className="w-6 h-6" /> :
                   appt.status === 'completed' ? <CheckCircle className="w-6 h-6" /> :
                   <XCircle className="w-6 h-6" />}
                </div>
                <div>
                  <h4 className="font-bold text-slate-900">
                    {isPatient ? `Dr. ${appt.doctorName}` : appt.patientName}
                  </h4>
                  <p className="text-sm text-slate-500">{appt.date} at {appt.time}</p>
                  {appt.reason && (
                    <p className="text-xs text-slate-400 mt-1 italic">Reason: {appt.reason}</p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className={cn(
                  "px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider",
                  appt.status === 'confirmed' ? "bg-green-100 text-green-700" :
                  appt.status === 'pending' ? "bg-amber-100 text-amber-700" :
                  appt.status === 'completed' ? "bg-blue-100 text-blue-700" :
                  "bg-red-100 text-red-700"
                )}>
                  {appt.status}
                </span>
                {(isDoctor || isAdmin) && appt.status === 'pending' && (
                  <>
                    <Button size="sm" onClick={() => updateStatus(appt.id, 'confirmed')}>Confirm</Button>
                    <Button size="sm" variant="danger" onClick={() => updateStatus(appt.id, 'cancelled')}>Cancel</Button>
                  </>
                )}
                {isDoctor && appt.status === 'confirmed' && (
                  <Link to={`/treatment/${appt.id}`}>
                    <Button size="sm" variant="secondary">Treat Patient</Button>
                  </Link>
                )}
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
};

const Patients = () => {
  const { isAdmin } = useAuth();
  const [patients, setPatients] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [formData, setFormData] = useState({ name: '', age: '', gender: 'Male', phone: '', email: '', uid: '' });

  useEffect(() => {
    const unsubscribe = onSnapshot(collection(db, 'patients'), (snapshot) => {
      setPatients(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });
    return () => unsubscribe();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const uid = formData.uid || `p_${Date.now()}`;
      await setDoc(doc(db, 'patients', uid), {
        ...formData,
        uid,
        age: parseInt(formData.age),
        role: 'patient',
        createdAt: new Date().toISOString()
      });
      toast.success('Patient registered successfully');
      setIsAdding(false);
      setFormData({ name: '', age: '', gender: 'Male', phone: '', email: '', uid: '' });
    } catch (error) {
      console.error(error);
      toast.error('Failed to register patient');
    }
  };

  const filtered = patients.filter(p => p.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Patients</h1>
          <p className="text-slate-500">Manage hospital patient records.</p>
        </div>
        {isAdmin && (
          <Button onClick={() => setIsAdding(true)} className="gap-2">
            <UserPlus className="w-4 h-4" />
            Add Patient
          </Button>
        )}
      </div>

      {isAdding && (
        <Card className="p-6">
          <h3 className="text-lg font-bold mb-4">Register New Patient</h3>
          <form onSubmit={handleAdd} className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Input placeholder="Full Name" required value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
            <Input placeholder="Age" type="number" required value={formData.age} onChange={e => setFormData({...formData, age: e.target.value})} />
            <Select required value={formData.gender} onChange={e => setFormData({...formData, gender: e.target.value})}>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </Select>
            <Input placeholder="Phone Number" required value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} />
            <Input placeholder="Email Address" type="email" required value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} />
            <Input placeholder="Custom UID (Optional)" value={formData.uid} onChange={e => setFormData({...formData, uid: e.target.value})} />
            <div className="md:col-span-3 flex justify-end gap-3">
              <Button type="button" variant="outline" onClick={() => setIsAdding(false)}>Cancel</Button>
              <Button type="submit">Register Patient</Button>
            </div>
          </form>
        </Card>
      )}

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-5 h-5" />
        <Input 
          className="pl-10" 
          placeholder="Search patients by name..." 
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-6 py-4 text-sm font-semibold text-slate-900">Name</th>
                <th className="px-6 py-4 text-sm font-semibold text-slate-900">Age/Gender</th>
                <th className="px-6 py-4 text-sm font-semibold text-slate-900">Phone</th>
                <th className="px-6 py-4 text-sm font-semibold text-slate-900">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-6 py-4">
                    <p className="font-medium text-slate-900">{p.name}</p>
                    <p className="text-xs text-slate-500">{p.email}</p>
                  </td>
                  <td className="px-6 py-4 text-sm text-slate-600">
                    {p.age} yrs / {p.gender}
                  </td>
                  <td className="px-6 py-4 text-sm text-slate-600">{p.phone}</td>
                  <td className="px-6 py-4">
                    <Link to={`/history/${p.uid}`}>
                      <Button variant="ghost" size="sm">View Records</Button>
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};

const Doctors = () => {
  const [doctors, setDoctors] = useState<any[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({ name: '', specialization: '', email: '', phone: '', password: '' });

  useEffect(() => {
    const unsubscribe = onSnapshot(collection(db, 'doctors'), (snapshot) => {
      setDoctors(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });
    return () => unsubscribe();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      // Use a secondary app instance to create the user without logging out the current admin
      const secondaryApp = initializeApp(firebaseConfig, `Secondary_${Date.now()}`);
      const secondaryAuth = getAuth(secondaryApp);
      
      const userCredential = await createUserWithEmailAndPassword(secondaryAuth, formData.email, formData.password);
      const newDoctorUid = userCredential.user.uid;

      await setDoc(doc(db, 'doctors', newDoctorUid), {
        uid: newDoctorUid,
        name: formData.name,
        specialization: formData.specialization,
        email: formData.email,
        phone: formData.phone,
        role: 'doctor',
        createdAt: new Date().toISOString()
      });

      toast.success('Doctor account and profile created successfully');
      setIsAdding(false);
      setFormData({ name: '', specialization: '', email: '', phone: '', password: '' });
    } catch (error: any) {
      console.error(error);
      toast.error(error.message || 'Failed to add doctor.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Doctors</h1>
          <p className="text-slate-500">Manage medical staff.</p>
        </div>
        <Button onClick={() => setIsAdding(true)} className="gap-2">
          <Plus className="w-4 h-4" />
          Add Doctor
        </Button>
      </div>

      {isAdding && (
        <Card className="p-6">
          <h3 className="text-lg font-bold mb-4">Register New Doctor</h3>
          <form onSubmit={handleAdd} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input placeholder="Full Name" required value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
            <Input placeholder="Specialization (e.g. Cardiology)" required value={formData.specialization} onChange={e => setFormData({...formData, specialization: e.target.value})} />
            <Input placeholder="Email Address" type="email" required value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} />
            <Input placeholder="Phone Number" required value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} />
            <Input placeholder="Login Password" type="password" required minLength={6} value={formData.password} onChange={e => setFormData({...formData, password: e.target.value})} />
            <div className="md:col-span-2 flex justify-end gap-3">
              <Button type="button" variant="outline" onClick={() => setIsAdding(false)} disabled={isLoading}>Cancel</Button>
              <Button type="submit" disabled={isLoading}>{isLoading ? 'Creating Account...' : 'Create Doctor Account'}</Button>
            </div>
          </form>
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {doctors.map((d) => (
          <Card key={d.id} className="p-6">
            <div className="flex items-center justify-between gap-4 mb-4">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center">
                  <Stethoscope className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="font-bold text-slate-900">{d.name}</h4>
                  <p className="text-sm text-blue-600 font-medium">{d.specialization}</p>
                </div>
              </div>
              <Button 
                variant="ghost" 
                size="sm" 
                className="text-red-500 hover:text-red-700 hover:bg-red-50"
                onClick={async () => {
                  if (confirm('Are you sure you want to remove this doctor? This will only remove their profile, not their login account.')) {
                    try {
                      await deleteDoc(doc(db, 'doctors', d.id));
                      toast.success('Doctor profile removed');
                    } catch (error) {
                      console.error(error);
                      toast.error('Failed to remove doctor');
                    }
                  }
                }}
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
            <div className="space-y-2 text-sm text-slate-600 border-t border-slate-100 pt-4">
              <p className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-slate-400" />
                {d.email}
              </p>
              <p className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-slate-400" />
                Available: Mon-Fri
              </p>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
};

const Billing = () => {
  const { user, isAdmin, isPatient } = useAuth();
  const [bills, setBills] = useState<any[]>([]);
  const [isCreating, setIsCreating] = useState(false);
  const [patients, setPatients] = useState<any[]>([]);
  const [formData, setFormData] = useState({ patientId: '', amount: '', description: '' });

  useEffect(() => {
    if (!user) return;
    let q = query(collection(db, 'bills'));
    if (isPatient) q = query(collection(db, 'bills'), where('patientId', '==', user.uid));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      setBills(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });

    if (isAdmin) {
      const unsubscribePatients = onSnapshot(collection(db, 'patients'), (s) => {
        setPatients(s.docs.map(d => ({id: d.id, ...d.data()})));
      });
      return () => {
        unsubscribe();
        unsubscribePatients();
      };
    }

    return () => unsubscribe();
  }, [user, isAdmin, isPatient]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const patient = patients.find(p => p.uid === formData.patientId);
    try {
      await addDoc(collection(db, 'bills'), {
        patientId: formData.patientId,
        patientName: patient?.name || 'Unknown',
        amount: parseFloat(formData.amount),
        description: formData.description,
        paymentStatus: 'unpaid',
        createdAt: new Date().toISOString()
      });
      toast.success('Bill generated');
      setIsCreating(false);
    } catch (error) {
      console.error(error);
      toast.error('Failed to generate bill');
    }
  };

  const markPaid = async (id: string) => {
    try {
      await updateDoc(doc(db, 'bills', id), { paymentStatus: 'paid' });
      toast.success('Payment recorded');
    } catch (error) {
      console.error(error);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Billing & Payments</h1>
          <p className="text-slate-500">Manage invoices and financial records.</p>
        </div>
        {isAdmin && (
          <Button onClick={() => setIsCreating(true)} className="gap-2">
            <Plus className="w-4 h-4" />
            Generate Bill
          </Button>
        )}
      </div>

      {isCreating && (
        <Card className="p-6">
          <h3 className="text-lg font-bold mb-4">Create New Invoice</h3>
          <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Select required value={formData.patientId} onChange={e => setFormData({...formData, patientId: e.target.value})}>
              <option value="">Select Patient</option>
              {patients.map(p => <option key={p.id} value={p.uid}>{p.name}</option>)}
            </Select>
            <Input placeholder="Amount ($)" type="number" required value={formData.amount} onChange={e => setFormData({...formData, amount: e.target.value})} />
            <Input placeholder="Description" className="md:col-span-2" required value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} />
            <div className="md:col-span-2 flex justify-end gap-3">
              <Button type="button" variant="outline" onClick={() => setIsCreating(false)}>Cancel</Button>
              <Button type="submit">Create Invoice</Button>
            </div>
          </form>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4">
        {bills.map((bill) => (
          <Card key={bill.id} className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className={cn(
                "w-12 h-12 rounded-lg flex items-center justify-center",
                bill.paymentStatus === 'paid' ? "bg-green-100 text-green-600" : "bg-red-100 text-red-600"
              )}>
                <CreditCard className="w-6 h-6" />
              </div>
              <div>
                <h4 className="font-bold text-slate-900">{isAdmin ? bill.patientName : 'Medical Services'}</h4>
                <p className="text-sm text-slate-500">{bill.description}</p>
                <p className="text-xs text-slate-400">{format(new Date(bill.createdAt), 'MMM d, yyyy')}</p>
              </div>
            </div>
            <div className="flex items-center gap-6">
              <div className="text-right">
                <p className="text-xl font-bold text-slate-900">${bill.amount.toFixed(2)}</p>
                <span className={cn(
                  "text-xs font-bold uppercase",
                  bill.paymentStatus === 'paid' ? "text-green-600" : "text-red-600"
                )}>
                  {bill.paymentStatus}
                </span>
              </div>
              {isAdmin && bill.paymentStatus === 'unpaid' && (
                <Button size="sm" onClick={() => markPaid(bill.id)}>Mark Paid</Button>
              )}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
};

const HistoryPage = () => {
  const { user, profile, isAdmin, isDoctor, isPatient } = useAuth();
  const { patientId } = useParams();
  const [history, setHistory] = useState<any[]>([]);
  const [targetPatient, setTargetPatient] = useState<any>(null);

  useEffect(() => {
    if (!user) return;
    
    let targetId = patientId || (isPatient ? user.uid : null);
    
    if (targetId) {
      const q = query(collection(db, 'treatments'), where('patientId', '==', targetId));
      const unsubscribe = onSnapshot(q, (snapshot) => {
        setHistory(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      });

      // Fetch patient name if viewing someone else's history
      if (patientId) {
        getDoc(doc(db, 'patients', patientId)).then(s => {
          if (s.exists()) setTargetPatient(s.data());
        });
      }

      return () => unsubscribe();
    } else if (isAdmin || isDoctor) {
      // If admin/doctor and no specific patient, show all or recent
      const q = query(collection(db, 'treatments'));
      const unsubscribe = onSnapshot(q, (snapshot) => {
        setHistory(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      });
      return () => unsubscribe();
    }
  }, [user, isPatient, isAdmin, isDoctor, patientId]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          {targetPatient ? `${targetPatient.name}'s Medical History` : 'Medical History'}
        </h1>
        <p className="text-slate-500">View past diagnoses and treatments.</p>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {history.length === 0 ? (
          <Card className="p-12 text-center">
            <History className="w-12 h-12 text-slate-300 mx-auto mb-4" />
            <p className="text-slate-500">No medical records found.</p>
            <p className="text-sm text-slate-400 mt-2">
              Medical records are created when a doctor completes a treatment session.
            </p>
          </Card>
        ) : (
          history.map((h) => (
            <Card key={h.id} className="p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-blue-100 text-blue-600 rounded-lg">
                    <Stethoscope className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900">Diagnosis: {h.diagnosis}</h4>
                    <p className="text-sm text-slate-500">Treated by Dr. {h.doctorName || 'Unknown'}</p>
                  </div>
                </div>
                <span className="text-sm text-slate-400">{format(new Date(h.date), 'MMM d, yyyy')}</span>
              </div>
              <div className="bg-slate-50 p-4 rounded-lg border border-slate-100">
                <h5 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Prescription</h5>
                <p className="text-slate-700">{h.prescription}</p>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
};

const TreatmentPage = () => {
  const { user, profile } = useAuth();
  const { appointmentId } = useParams();
  const navigate = useNavigate();
  const [appointment, setAppointment] = useState<any>(null);
  const [formData, setFormData] = useState({ diagnosis: '', prescription: '' });

  useEffect(() => {
    if (appointmentId) {
      getDoc(doc(db, 'appointments', appointmentId)).then(s => {
        if (s.exists()) setAppointment({ id: s.id, ...s.data() });
      });
    }
  }, [appointmentId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!appointment || !user || !profile) return;

    try {
      await addDoc(collection(db, 'treatments'), {
        appointmentId: appointment.id,
        patientId: appointment.patientId,
        patientName: appointment.patientName,
        doctorId: user.uid,
        doctorName: profile.name,
        diagnosis: formData.diagnosis,
        prescription: formData.prescription,
        date: new Date().toISOString()
      });

      await updateDoc(doc(db, 'appointments', appointment.id), { status: 'completed' });
      
      toast.success('Treatment recorded successfully');
      navigate('/appointments');
    } catch (error) {
      console.error(error);
      toast.error('Failed to record treatment');
    }
  };

  if (!appointment) return <div>Loading...</div>;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Treat Patient</h1>
        <p className="text-slate-500">Patient: {appointment.patientName}</p>
      </div>

      <Card className="p-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Diagnosis</label>
            <textarea
              required
              className="w-full min-h-[100px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              placeholder="Enter diagnosis details..."
              value={formData.diagnosis}
              onChange={e => setFormData({...formData, diagnosis: e.target.value})}
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Prescription</label>
            <textarea
              required
              className="w-full min-h-[150px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              placeholder="Enter medication and dosage instructions..."
              value={formData.prescription}
              onChange={e => setFormData({...formData, prescription: e.target.value})}
            />
          </div>
          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="outline" onClick={() => navigate('/appointments')}>Cancel</Button>
            <Button type="submit">Complete Treatment</Button>
          </div>
        </form>
      </Card>
    </div>
  );
};

// --- Auth Provider ---

const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const testConnection = async () => {
      try {
        await getDocFromServer(doc(db, '_connection_test_', 'ping'));
      } catch (error: any) {
        console.error('Firestore Connection Test Failed:', error);
        if (error.message?.includes('the client is offline') || error.code === 'unavailable') {
          toast.error('Could not connect to Firestore. Please check your Firebase configuration or network.', {
            duration: 10000,
            description: 'The database might still be provisioning or the configuration is incorrect.'
          });
        }
      }
    };
    testConnection();

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        try {
          // Try to find profile in different collections
          const collections = ['patients', 'doctors', 'admins'];
          let foundProfile = null;

          for (const col of collections) {
            const docRef = doc(db, col, firebaseUser.uid);
            const docSnap = await getDoc(docRef);
            if (docSnap.exists()) {
              foundProfile = { ...docSnap.data(), id: docSnap.id };
              break;
            }
          }

          // If no profile found, check if it's the default admin
          if (!foundProfile) {
            const isAdminEmail = firebaseUser.email === "sukhpreetsingh.singh1010@gmail.com";
            const newProfile = {
              uid: firebaseUser.uid,
              name: firebaseUser.displayName || (isAdminEmail ? 'Admin' : 'New Patient'),
              email: firebaseUser.email || '',
              role: isAdminEmail ? 'admin' : 'patient',
              createdAt: new Date().toISOString()
            };
            const targetCol = isAdminEmail ? 'admins' : 'patients';
            await setDoc(doc(db, targetCol, firebaseUser.uid), newProfile);
            foundProfile = newProfile;
          }
          setProfile(foundProfile);
        } catch (error) {
          console.error('Error fetching profile:', error);
          // Fallback for admin if Firestore is down
          const isAdminEmail = firebaseUser.email === "sukhpreetsingh.singh1010@gmail.com";
          if (isAdminEmail) {
            setProfile({
              uid: firebaseUser.uid,
              name: firebaseUser.displayName || 'Admin',
              email: firebaseUser.email || '',
              role: 'admin'
            });
          }
        }
      } else {
        setProfile(null);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const value = {
    user,
    profile,
    loading,
    isAdmin: profile?.role === 'admin',
    isDoctor: profile?.role === 'doctor',
    isPatient: profile?.role === 'patient',
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-4">
          <Activity className="w-12 h-12 text-blue-600 animate-pulse" />
          <p className="text-slate-500 font-medium">Loading MediCare...</p>
        </div>
      </div>
    );
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

// --- Main App ---

export default function App() {
  return (
    <AuthProvider>
      <Router>
        <Toaster position="top-right" richColors />
        <Routes>
          <Route path="/login" element={<AuthGuard isPublic><Login /></AuthGuard>} />
          <Route path="/" element={<AuthGuard><Layout><Dashboard /></Layout></AuthGuard>} />
          <Route path="/appointments" element={<AuthGuard><Layout><Appointments /></Layout></AuthGuard>} />
          <Route path="/patients" element={<AuthGuard><Layout><Patients /></Layout></AuthGuard>} />
          <Route path="/doctors" element={<AuthGuard><Layout><Doctors /></Layout></AuthGuard>} />
          <Route path="/billing" element={<AuthGuard><Layout><Billing /></Layout></AuthGuard>} />
          <Route path="/history" element={<AuthGuard><Layout><HistoryPage /></Layout></AuthGuard>} />
          <Route path="/history/:patientId" element={<AuthGuard><Layout><HistoryPage /></Layout></AuthGuard>} />
          <Route path="/treatment/:appointmentId" element={<AuthGuard><Layout><TreatmentPage /></Layout></AuthGuard>} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </Router>
    </AuthProvider>
  );
}

const AuthGuard = ({ children, isPublic = false }: { children: React.ReactNode; isPublic?: boolean }) => {
  const { user } = useAuth();
  if (!user && !isPublic) return <Navigate to="/login" />;
  if (user && isPublic) return <Navigate to="/" />;
  return <>{children}</>;
}
