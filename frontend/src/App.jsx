import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import Navbar from './components/layout/Navbar';
import Footer from './components/layout/Footer';
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import DoubtList from './pages/DoubtList';
import DoubtDetail from './pages/DoubtDetail';
import CreateDoubt from './pages/CreateDoubt';
import Notifications from './pages/Notifications';
import Profile from './pages/Profile';

import CheckEmail from './pages/CheckEmail';
import VerifyEmail from './pages/VerifyEmail';
import Admin from './pages/Admin';

function App({ verificationToken }) {
  const location = useLocation();
  // Verification renders without avatar requests, socket connections or session restoration.
  if (location.pathname === '/verify-email') return <VerifyEmail token={verificationToken} />;
  return (
    <AuthProvider>
      <SocketProvider>
        <Navbar />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/check-email" element={<CheckEmail />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/register" element={<Register />} />
          <Route path="/doubts" element={<DoubtList />} />
          <Route path="/doubts/:id" element={<DoubtDetail />} />
          <Route path="/create" element={<CreateDoubt />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/profile/:userId" element={<Profile />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <Footer />
      </SocketProvider>
    </AuthProvider>
  );
}

export default App;