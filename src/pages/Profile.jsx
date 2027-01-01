import { useState, useRef, useEffect, useCallback } from 'react';
import { 
    User, Mail, Shield, Camera, ChevronDown, Check, ArrowLeft,
    Building2, Database, Clock, Globe, KeyRound, Eye, EyeOff,
    FileSignature, ShieldCheck, ServerCrash, Trash2, Edit3, X,
    RotateCcw, RotateCw, Minus, Plus
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import SignaturePad from '../components/documents/SignaturePad';
import APIbridge from '../services/APIbridge';
import { formatDateTime } from '../utils/dateUtils';
import AutoResizeTextarea from '../components/common/AutoResizeTextarea';

const TIMEZONE_OPTIONS = [
    { value: 'Asia/Kolkata', label: 'Asia/Kolkata (IST - India Standard Time)' },
    { value: 'Asia/Dubai', label: 'Asia/Dubai (GST - Gulf Standard Time)' },
    { value: 'Asia/Riyadh', label: 'Asia/Riyadh (AST - Arabia Standard Time)' },
    { value: 'Asia/Qatar', label: 'Asia/Qatar (AST - Arabia Standard Time)' },
    { value: 'Asia/Singapore', label: 'Asia/Singapore (SGT - Singapore Time)' },
    { value: 'Asia/Tokyo', label: 'Asia/Tokyo (JST - Japan Standard Time)' },
    { value: 'Asia/Hong_Kong', label: 'Asia/Hong_Kong (HKT - Hong Kong Time)' },
    { value: 'Asia/Bangkok', label: 'Asia/Bangkok (ICT - Indochina Time)' },
    { value: 'UTC', label: 'UTC (Coordinated Universal Time)' },
    { value: 'Europe/London', label: 'Europe/London (GMT/BST - UK Time)' },
    { value: 'Europe/Paris', label: 'Europe/Paris (CET/CEST - Central European Time)' },
    { value: 'Europe/Berlin', label: 'Europe/Berlin (CET/CEST - Germany Time)' },
    { value: 'America/New_York', label: 'America/New_York (EST/EDT - Eastern Time)' },
    { value: 'America/Chicago', label: 'America/Chicago (CST/CDT - Central Time)' },
    { value: 'America/Denver', label: 'America/Denver (MST/MDT - Mountain Time)' },
    { value: 'America/Los_Angeles', label: 'America/Los_Angeles (PST/PDT - Pacific Time)' },
    { value: 'Australia/Sydney', label: 'Australia/Sydney (AEST/AEDT - Sydney Time)' },
];

export default function Profile() {
    const { user, organisation, refreshUser } = useApp();
    const navigate = useNavigate();

    const [activeTab, setActiveTab] = useState('personal'); // 'personal' | 'password' | 'access' | 'privacy' | 'signature'
    const [isTzDropdownOpen, setIsTzDropdownOpen] = useState(false);
    const tzDropdownRef = useRef(null);

    // Load custom profile details
    const userKey = user?.id || user?.user_id || user?.username || user?.email || 'default';

    const [customProfile, setCustomProfile] = useState(() => {
        try {
            const raw = localStorage.getItem(`scanify_user_custom_profile_${userKey}`);
            return raw ? JSON.parse(raw) : null;
        } catch {
            return null;
        }
    });
    
    const initialFirstName = user?.first_name || '';
    const initialLastName = user?.last_name || '';
    const initialEmpId = String(user?.emp_id || user?.employee_id || '');
    const initialDepartment = String(user?.department || '');
    const initialPhone = String(user?.phone || '');
    const initialAddress = String(user?.address || '');
    const initialTimezone = user?.timezone || user?.user_timezone || localStorage.getItem('scanify_custom_timezone') || user?.org_timezone || 'Asia/Kolkata';

    const [firstName, setFirstName] = useState(initialFirstName);
    const [lastName, setLastName] = useState(initialLastName);
    const [empId, setEmpId] = useState(initialEmpId);
    const [department, setDepartment] = useState(initialDepartment);
    const [phone, setPhone] = useState(initialPhone);
    const [address, setAddress] = useState(initialAddress);
    const [email] = useState(user?.email || '');
    const [timezone, setTimezone] = useState(initialTimezone);
    const [savedNotice, setSavedNotice] = useState(false);
    const [saveError, setSaveError] = useState(null);
    const [isSaving, setIsSaving] = useState(false);

    const rawFullName = [firstName, lastName].filter(Boolean).join(' ') || String(user?.full_name || user?.username || user?.name || user?.email || 'User');

    // Name Word Count Validation (Max 10 words each)
    const countWords = (str) => (str ? str.trim().split(/\s+/).filter(Boolean).length : 0);
    const firstNameWords = countWords(firstName);
    const lastNameWords = countWords(lastName);
    const isFirstNameInvalid = firstNameWords > 10;
    const isLastNameInvalid = lastNameWords > 10;
    const isNameInvalid = isFirstNameInvalid || isLastNameInvalid;

    // Password State (Strictly Client-side UI)
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showCurrentPassword, setShowCurrentPassword] = useState(false);
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [passwordNotice, setPasswordNotice] = useState(null); // { type: 'success'|'error', text: string }

    // Custom Avatar & Banner States (Per-user namespaced)
    const [avatarImage, setAvatarImage] = useState(() => {
        if (user?.user_image) return user.user_image;
        try {
            return localStorage.getItem(`scanify_custom_avatar_${userKey}`) || null;
        } catch {
            return null;
        }
    });

    const [bannerImage, setBannerImage] = useState(() => {
        if (user?.banner_image) return user.banner_image;
        try {
            return localStorage.getItem(`scanify_custom_banner_${userKey}`) || null;
        } catch {
            return null;
        }
    });

    // Saved Signature State (for E-Signature tab - shared across Profile & Annotation Screen)
    const [savedSignature, setSavedSignature] = useState(() => {
        if (user?.signature) return user.signature;
        try {
            return (userKey ? localStorage.getItem(`scanify_user_signature_${userKey}`) : null) || null;
        } catch {
            return null;
        }
    });
    const [showSignatureModal, setShowSignatureModal] = useState(false);

    // Sync state when active user changes
    useEffect(() => {
        if (!user) return;
        const key = user?.id || user?.user_id || user?.username || user?.email || 'default';
        try {
            const raw = localStorage.getItem(`scanify_user_custom_profile_${key}`);
            const profile = raw ? JSON.parse(raw) : null;
            setCustomProfile(profile);

            setFirstName(user?.first_name || '');
            setLastName(user?.last_name || '');
            setEmpId(user?.emp_id || user?.employee_id || '');
            setDepartment(user?.department || '');
            setPhone(user?.phone || '');
            setAddress(user?.address || '');
            setTimezone(user?.timezone || user?.user_timezone || localStorage.getItem('scanify_custom_timezone') || user?.org_timezone || 'Asia/Kolkata');

            setAvatarImage(user?.user_image || localStorage.getItem(`scanify_custom_avatar_${key}`) || null);
            setBannerImage(user?.banner_image || localStorage.getItem(`scanify_custom_banner_${key}`) || null);
            setSavedSignature(user?.signature || (key ? localStorage.getItem(`scanify_user_signature_${key}`) : null) || null);
        } catch {
            // ignore
        }
    }, [user]);

    // Handle outside click to close timezone dropdown
    useEffect(() => {
        if (!isTzDropdownOpen) return;
        const handleOutsideClick = (e) => {
            if (tzDropdownRef.current && !tzDropdownRef.current.contains(e.target)) {
                setIsTzDropdownOpen(false);
            }
        };
        document.addEventListener('pointerdown', handleOutsideClick);
        return () => document.removeEventListener('pointerdown', handleOutsideClick);
    }, [isTzDropdownOpen]);

    // Image Crop Modal State (Dual-Mode: avatar | banner)
    const [isCropOpen, setIsCropOpen] = useState(false);
    const [cropMode, setCropMode] = useState('avatar'); // 'avatar' | 'banner'
    const [imageMeta, setImageMeta] = useState(null); // { src, naturalWidth, naturalHeight, fitScale }
    const [cropZoom, setCropZoom] = useState(1);
    const [cropRotation, setCropRotation] = useState(0);
    const [cropOffset, setCropOffset] = useState({ x: 0, y: 0 });
    const isDraggingRef = useRef(false);
    const dragStartRef = useRef({ x: 0, y: 0 });

    const avatarInputRef = useRef(null);
    const bannerInputRef = useRef(null);

    // Logo / Avatar initial is derived from first name, full name, username, or email
    const userInitial = (firstName || user?.first_name || user?.username || user?.email || 'U').trim().charAt(0).toUpperCase();

    const handleAvatarSelect = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = () => {
            const src = reader.result;
            const img = new Image();
            img.onload = () => {
                const apertureSize = 200; // 200px circular aperture
                const fitScale = Math.min(apertureSize / img.naturalWidth, apertureSize / img.naturalHeight);
                setImageMeta({
                    src,
                    naturalWidth: img.naturalWidth,
                    naturalHeight: img.naturalHeight,
                    fitScale
                });
                setCropMode('avatar');
                setCropZoom(1);
                setCropRotation(0);
                setCropOffset({ x: 0, y: 0 });
                setIsCropOpen(true);
            };
            img.src = src;
        };
        reader.readAsDataURL(file);
        e.target.value = '';
    };

    // Smooth window-level pointer drag listeners for the crop tool
    const handleCropPointerDown = (e) => {
        isDraggingRef.current = true;
        dragStartRef.current = {
            x: e.clientX - cropOffset.x,
            y: e.clientY - cropOffset.y
        };

        const handlePointerMove = (ev) => {
            if (!isDraggingRef.current) return;
            setCropOffset({
                x: ev.clientX - dragStartRef.current.x,
                y: ev.clientY - dragStartRef.current.y
            });
        };

        const handlePointerUp = () => {
            isDraggingRef.current = false;
            window.removeEventListener('pointermove', handlePointerMove);
            window.removeEventListener('pointerup', handlePointerUp);
        };

        window.addEventListener('pointermove', handlePointerMove);
        window.addEventListener('pointerup', handlePointerUp);
    };

    const handleApplyCrop = () => {
        if (!imageMeta) return;

        const image = new Image();
        image.onload = () => {
            if (cropMode === 'banner') {
                const outputWidth = 1200;
                const outputHeight = 400;
                const apertureWidth = 360;
                const scaleFactor = outputWidth / apertureWidth;

                const canvas = document.createElement('canvas');
                canvas.width = outputWidth;
                canvas.height = outputHeight;
                const ctx = canvas.getContext('2d');

                ctx.fillStyle = '#101b33';
                ctx.fillRect(0, 0, outputWidth, outputHeight);

                ctx.translate(outputWidth / 2 + cropOffset.x * scaleFactor, outputHeight / 2 + cropOffset.y * scaleFactor);
                ctx.rotate((cropRotation * Math.PI) / 180);

                const drawWidth = imageMeta.naturalWidth * imageMeta.fitScale * cropZoom * scaleFactor;
                const drawHeight = imageMeta.naturalHeight * imageMeta.fitScale * cropZoom * scaleFactor;

                ctx.drawImage(
                    image,
                    -drawWidth / 2,
                    -drawHeight / 2,
                    drawWidth,
                    drawHeight
                );

                const croppedDataUrl = canvas.toDataURL('image/jpeg', 0.92);
                setBannerImage(croppedDataUrl);
                try {
                    localStorage.setItem(`scanify_custom_banner_${userKey}`, croppedDataUrl);
                } catch (err) {
                    console.warn('Could not cache banner locally', err);
                }
                APIbridge.updateProfile({ banner_image: croppedDataUrl }).then(() => {
                    if (refreshUser) refreshUser();
                }).catch(err => {
                    console.error('Failed to save banner to database', err);
                });
            } else {
                const outputSize = 400; // Crisp high-res avatar
                const apertureSize = 200;
                const scaleFactor = outputSize / apertureSize;

                const canvas = document.createElement('canvas');
                canvas.width = outputSize;
                canvas.height = outputSize;
                const ctx = canvas.getContext('2d');

                // Circular clip mask
                ctx.beginPath();
                ctx.arc(outputSize / 2, outputSize / 2, outputSize / 2, 0, Math.PI * 2);
                ctx.closePath();
                ctx.clip();

                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, outputSize, outputSize);

                // Exact transformation matching the DOM preview
                ctx.translate(outputSize / 2 + cropOffset.x * scaleFactor, outputSize / 2 + cropOffset.y * scaleFactor);
                ctx.rotate((cropRotation * Math.PI) / 180);

                const drawWidth = imageMeta.naturalWidth * imageMeta.fitScale * cropZoom * scaleFactor;
                const drawHeight = imageMeta.naturalHeight * imageMeta.fitScale * cropZoom * scaleFactor;

                ctx.drawImage(
                    image,
                    -drawWidth / 2,
                    -drawHeight / 2,
                    drawWidth,
                    drawHeight
                );

                const croppedDataUrl = canvas.toDataURL('image/png', 0.95);
                setAvatarImage(croppedDataUrl);
                try {
                    localStorage.setItem(`scanify_custom_avatar_${userKey}`, croppedDataUrl);
                    window.dispatchEvent(new Event('scanify_avatar_updated'));
                } catch (err) {
                    console.warn('Could not cache avatar locally', err);
                }
                APIbridge.updateProfile({ user_image: croppedDataUrl }).then(() => {
                    if (refreshUser) refreshUser();
                }).catch(err => {
                    console.error('Failed to save avatar to database', err);
                });
            }
            setIsCropOpen(false);
            setImageMeta(null);
        };
        image.src = imageMeta.src;
    };

    const handleRemoveAvatar = async () => {
        setAvatarImage(null);
        try {
            localStorage.removeItem(`scanify_custom_avatar_${userKey}`);
            window.dispatchEvent(new Event('scanify_avatar_updated'));
        } catch (err) {
            console.warn('Could not remove avatar locally', err);
        }
        try {
            await APIbridge.updateProfile({ user_image: null });
            if (refreshUser) await refreshUser();
        } catch (err) {
            console.error('Failed to remove avatar from database', err);
        }
    };

    const handleBannerUpload = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = () => {
            const src = reader.result;
            const img = new Image();
            img.onload = () => {
                const apertureWidth = 360;
                const apertureHeight = 120;
                const fitScale = Math.min(apertureWidth / img.naturalWidth, apertureHeight / img.naturalHeight);
                setImageMeta({
                    src,
                    naturalWidth: img.naturalWidth,
                    naturalHeight: img.naturalHeight,
                    fitScale
                });
                setCropMode('banner');
                setCropZoom(1);
                setCropRotation(0);
                setCropOffset({ x: 0, y: 0 });
                setIsCropOpen(true);
            };
            img.src = src;
        };
        reader.readAsDataURL(file);
        e.target.value = '';
    };

    const handleRemoveBanner = async () => {
        setBannerImage(null);
        try {
            localStorage.removeItem(`scanify_custom_banner_${userKey}`);
        } catch (err) {
            console.warn('Could not remove banner locally', err);
        }
        try {
            await APIbridge.updateProfile({ banner_image: null });
            if (refreshUser) await refreshUser();
        } catch (err) {
            console.error('Failed to remove banner from database', err);
        }
    };

    // Handle immediate timezone selection
    const handleTimezoneSelect = async (tz) => {
        setTimezone(tz);
        try {
            localStorage.setItem('scanify_custom_timezone', tz);
            const key = user?.id || user?.user_id || user?.username || user?.email || 'default';
            const raw = localStorage.getItem(`scanify_user_custom_profile_${key}`);
            const existingProfile = raw ? JSON.parse(raw) : {};
            existingProfile.timezone = tz;
            localStorage.setItem(`scanify_user_custom_profile_${key}`, JSON.stringify(existingProfile));
            setCustomProfile(existingProfile);
        } catch (err) {
            console.warn('Failed to cache timezone update', err);
        }
        window.dispatchEvent(new CustomEvent('scanify_timezone_changed', { detail: tz }));
        try {
            await APIbridge.updateProfile({ timezone: tz });
            if (refreshUser) await refreshUser();
        } catch (err) {
            console.error('Failed to update timezone in database', err);
        }
    };

    // Update First Name, Last Name, Emp ID, Department, Phone, Address
    const handleUpdateDetails = async (e) => {
        e.preventDefault();
        setIsSaving(true);
        setSaveError(null);

        const cleanFirst = firstName.trim();
        const cleanLast = lastName.trim();

        if (firstNameWords > 10) {
            setSaveError(`First name cannot exceed 10 words (currently ${firstNameWords} words).`);
            setIsSaving(false);
            return;
        }
        if (lastNameWords > 10) {
            setSaveError(`Last name cannot exceed 10 words (currently ${lastNameWords} words).`);
            setIsSaving(false);
            return;
        }
        if (empId.trim().length > 10) {
            setSaveError('Employee ID cannot exceed 10 characters.');
            setIsSaving(false);
            return;
        }
        if (department.trim().length > 100) {
            setSaveError('Department / Designation cannot exceed 100 characters.');
            setIsSaving(false);
            return;
        }
        if (phone.trim().length > 10) {
            setSaveError('Contact Phone cannot exceed 10 characters.');
            setIsSaving(false);
            return;
        }
        if (address.trim().length > 250) {
            setSaveError('Office Location / Address cannot exceed 250 characters.');
            setIsSaving(false);
            return;
        }

        const updatedFullName = `${cleanFirst} ${cleanLast}`.trim() || user?.username || user?.email || 'User';
        const profileData = {
            firstName: cleanFirst,
            lastName: cleanLast,
            fullName: updatedFullName,
            empId: empId.trim(),
            department: department.trim(),
            phone: phone.trim(),
            address: address.trim(),
            timezone: timezone
        };
        setFirstName(cleanFirst);
        setLastName(cleanLast);
        setEmpId(profileData.empId);
        setDepartment(profileData.department);
        setPhone(profileData.phone);
        setAddress(profileData.address);
        setTimezone(timezone);
        setCustomProfile(profileData);

        try {
            // Save directly to PostgreSQL database (username remains unchanged)
            await APIbridge.updateProfile({
                first_name: cleanFirst,
                last_name: cleanLast,
                emp_id: profileData.empId,
                department: profileData.department,
                phone: profileData.phone,
                address: profileData.address,
                timezone: profileData.timezone
            });

            // Keep local cache as secondary offline fallback
            try {
                localStorage.setItem(`scanify_user_custom_profile_${userKey}`, JSON.stringify(profileData));
                localStorage.setItem('scanify_custom_timezone', timezone);
                window.dispatchEvent(new Event('scanify_avatar_updated'));
                window.dispatchEvent(new CustomEvent('scanify_timezone_changed', { detail: timezone }));
            } catch (err) {
                console.warn('Failed to cache profile updates', err);
            }

            if (refreshUser) {
                await refreshUser();
            }

            setSavedNotice(true);
            setTimeout(() => setSavedNotice(false), 3000);
        } catch (err) {
            console.error('Failed to persist profile updates to database', err);
            setSaveError(err.response?.data?.message || err.message || 'Failed to save profile information to server.');
        } finally {
            setIsSaving(false);
        }
    };

    // Secure Backend Password Update
    const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
    const handleUpdatePassword = async (e) => {
        e.preventDefault();
        if (!currentPassword) {
            setPasswordNotice({ type: 'error', text: 'Please enter your current password.' });
            return;
        }
        if (!newPassword || newPassword.length < 6) {
            setPasswordNotice({ type: 'error', text: 'New password must be at least 6 characters long.' });
            return;
        }
        if (newPassword.length > 26) {
            setPasswordNotice({ type: 'error', text: 'New password cannot contain more than 26 characters.' });
            return;
        }
        if (newPassword === currentPassword) {
            setPasswordNotice({ type: 'error', text: 'New password cannot be the same as your current password.' });
            return;
        }
        if (newPassword !== confirmPassword) {
            setPasswordNotice({ type: 'error', text: 'New password and confirmation do not match.' });
            return;
        }

        setIsUpdatingPassword(true);
        try {
            const res = await APIbridge.changePassword(currentPassword, newPassword);
            setPasswordNotice({ type: 'success', text: res.message || 'Password successfully updated in database!' });
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
        } catch (err) {
            setPasswordNotice({ type: 'error', text: err.message || 'Failed to update password. Please check your current password.' });
        } finally {
            setIsUpdatingPassword(false);
            setTimeout(() => setPasswordNotice(null), 5000);
        }
    };

    const handleSaveSignature = async (sigDataUrl) => {
        setSavedSignature(sigDataUrl);
        try {
            localStorage.setItem('scanify_user_signature', sigDataUrl);
            localStorage.setItem(`scanify_user_signature_${userKey}`, sigDataUrl);
        } catch (err) {
            console.warn('Failed to save signature', err);
        }
        setShowSignatureModal(false);

        try {
            await APIbridge.updateProfile({ signature: sigDataUrl });
            if (refreshUser) await refreshUser();
        } catch (err) {
            console.error('Failed to save signature to database', err);
        }
    };

    const handleRemoveSignature = async () => {
        setSavedSignature(null);
        try {
            localStorage.removeItem('scanify_user_signature');
            localStorage.removeItem(`scanify_user_signature_${userKey}`);
        } catch (err) {
            console.warn('Failed to remove signature', err);
        }
        try {
            await APIbridge.updateProfile({ signature: null });
            if (refreshUser) await refreshUser();
        } catch (err) {
            console.error('Failed to remove signature from database', err);
        }
    };

    if (!user) {
        return (
            <div className="flex min-h-[60vh] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white p-8 shadow-sm">
                <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-rose-400/20 bg-rose-500/10">
                    <ServerCrash className="text-rose-500" size={32} />
                </div>
                <h3 className="text-xl font-bold tracking-tight text-slate-800">Session Unauthorized</h3>
                <p className="mt-2 text-center text-sm font-medium text-slate-600">
                    Please login through the centralized portal to continue.
                </p>
            </div>
        );
    }

    const orgName = user?.org_name || user?.org_display_name || organisation?.display_name || organisation?.name || 'saudi';
    const roleLabel =
        user.role === 'org_admin' ? 'Admin' :
        user.role === 'super_admin' ? 'Super Admin' :
        user.role || 'Admin';

    const rawLastLogin = user?.last_login_at || user?.lastLogin || user?.last_login;
    let lastLoginDisplay = 'Active Session';
    if (rawLastLogin) {
        try {
            const formatted = formatDateTime(rawLastLogin, { timeZone: timezone || 'Asia/Kolkata' });
            if (formatted && formatted !== '—') {
                lastLoginDisplay = formatted;
            }
        } catch {
            lastLoginDisplay = 'Active Session';
        }
    }

    const tabs = [
        { id: 'personal', label: 'Personal Details' },
        { id: 'password', label: 'Change Password' },
        { id: 'access', label: 'Access Controls' },
        { id: 'privacy', label: 'Privacy Policy' },
        { id: 'signature', label: 'E-Signature' }
    ];

    return (
        <div className="w-full min-h-full bg-[#f8fafc] text-slate-800 font-sans flex flex-col select-none overflow-y-auto pb-16 sm:pb-24">
            {/* Hidden File Pickers */}
            <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarSelect}
            />

            {/* Fixed Decorative Top Banner (Non-editable background) */}
            <div className="w-full relative h-40 sm:h-48 flex-shrink-0 overflow-hidden bg-gradient-to-r from-[#101b33] via-[#16274b] to-[#0c162b] border-b border-slate-800/40 shadow-sm">
                <div className="absolute inset-0 opacity-25 bg-[radial-gradient(#60a5fa_1px,transparent_1px)] [background-size:16px_16px]" />
                <div className="absolute -right-16 -top-16 w-80 h-80 rounded-full bg-blue-500/10 blur-3xl pointer-events-none" />
                <div className="absolute left-10 bottom-0 w-96 h-36 bg-teal-500/10 blur-2xl pointer-events-none" />

                {/* Back Button */}
                <div className="absolute top-4 right-4 sm:right-6 flex items-center z-20">
                    <button
                        onClick={() => navigate(-1)}
                        className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-white/95 hover:bg-white text-slate-800 rounded-xl text-xs font-semibold shadow-md backdrop-blur border border-slate-200/80 transition-all cursor-pointer"
                        title="Go back"
                    >
                        <ArrowLeft size={14} />
                        <span>Back</span>
                    </button>
                </div>
            </div>

            {/* Main Profile Grid (Starts from half of the banner, both cards perfectly equal in height) */}
            <div className="w-full px-4 sm:px-6 -mt-20 sm:-mt-24 z-10 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                
                {/* Left Box: Profile Overview */}
                <div className="lg:col-span-4 flex flex-col h-full">
                    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 flex flex-col justify-between h-full">
                        
                        {/* Avatar & Name Section */}
                        <div className="flex flex-col items-center w-full">
                            <div className="relative mb-2.5">
                                <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-teal-600 flex items-center justify-center text-white overflow-hidden shadow-lg ring-4 ring-white select-none">
                                    {avatarImage ? (
                                        <img src={avatarImage} alt="Profile" className="w-full h-full object-cover" />
                                    ) : (
                                        <div className="w-full h-full bg-gradient-to-br from-teal-500 to-teal-700 flex items-center justify-center font-bold text-4xl sm:text-5xl text-white">
                                            {userInitial}
                                        </div>
                                    )}
                                </div>
                                <button
                                    type="button"
                                    onClick={() => avatarInputRef.current?.click()}
                                    className="absolute bottom-1 right-1 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white border border-slate-300 shadow-lg flex items-center justify-center text-slate-700 hover:text-blue-600 hover:bg-slate-50 transition-all cursor-pointer ring-4 ring-white"
                                    title="Upload & Crop Profile Picture"
                                >
                                    <Camera size={18} className="stroke-[2.2]" />
                                </button>
                            </div>

                            <div className="flex items-center gap-2 mb-1.5">
                                <button
                                    type="button"
                                    onClick={() => avatarInputRef.current?.click()}
                                    className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline cursor-pointer"
                                >
                                    Change Photo
                                </button>
                                {avatarImage && (
                                    <>
                                        <span className="text-slate-300">•</span>
                                        <button
                                            type="button"
                                            onClick={handleRemoveAvatar}
                                            className="text-xs font-semibold text-slate-400 hover:text-rose-500 hover:underline cursor-pointer"
                                        >
                                            Remove
                                        </button>
                                    </>
                                )}
                            </div>

                            {/* Name & Role */}
                            <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight leading-snug mt-0.5 break-words break-all text-center max-w-full px-2">
                                {rawFullName}
                            </h2>
                            <p className="text-xs text-slate-500 font-medium mt-0.5">
                                {roleLabel}
                            </p>
                        </div>

                        <div className="w-full border-t border-slate-100 my-3" />

                        {/* Detailed Left Meta List (Clean, responsive layout with full character extension) */}
                        <div className="w-full flex flex-col space-y-2 text-left text-xs">
                            <div className="flex items-start justify-between py-2 px-3.5 rounded-xl bg-slate-50/80 border border-slate-100 gap-3">
                                <span className="text-slate-500 font-medium flex items-center gap-2 flex-shrink-0">
                                    <Building2 size={13} className="text-slate-400" />
                                    Organization
                                </span>
                                <span className="font-semibold text-slate-800 break-words break-all text-right flex-1">
                                    {orgName}
                                </span>
                            </div>

                            <div className="flex items-start justify-between py-2 px-3.5 rounded-xl bg-slate-50/80 border border-slate-100 gap-3">
                                <span className="text-slate-500 font-medium flex items-center gap-2 flex-shrink-0">
                                    <Shield size={13} className="text-slate-400" />
                                    Employee ID
                                </span>
                                <span className="font-mono font-semibold text-slate-800 break-words break-all text-right flex-1">
                                    {empId || user?.emp_id || user?.employee_id || 'N/A'}
                                </span>
                            </div>

                            <div className="flex items-start justify-between py-2 px-3.5 rounded-xl bg-slate-50/80 border border-slate-100 gap-3">
                                <span className="text-slate-500 font-medium flex items-center gap-2 flex-shrink-0">
                                    <User size={13} className="text-slate-400" />
                                    Username
                                </span>
                                <span className="font-semibold text-slate-800 break-words break-all text-right flex-1">
                                    {user?.username || user?.name || '—'}
                                </span>
                            </div>

                            <div className="flex items-start justify-between py-2 px-3.5 rounded-xl bg-slate-50/80 border border-slate-100 gap-3">
                                <span className="text-slate-500 font-medium flex items-center gap-2 flex-shrink-0">
                                    <Mail size={13} className="text-slate-400" />
                                    Email
                                </span>
                                <span className="font-semibold text-slate-800 break-words break-all text-right flex-1">
                                    {user?.email || '—'}
                                </span>
                            </div>

                            <div className="flex items-start justify-between py-2 px-3.5 rounded-xl bg-slate-50/80 border border-slate-100 gap-3">
                                <span className="text-slate-500 font-medium flex items-center gap-2 flex-shrink-0">
                                    <Clock size={13} className="text-slate-400" />
                                    Last Login
                                </span>
                                <span className="font-semibold text-slate-700 text-[11px] break-words text-right flex-1">
                                    {lastLoginDisplay}
                                </span>
                            </div>

                            <div className="flex items-center justify-between py-2 px-3.5 rounded-xl bg-slate-50/80 border border-slate-100 gap-3">
                                <span className="text-slate-500 font-medium flex items-center gap-2 flex-shrink-0">
                                    <ShieldCheck size={13} className="text-slate-400" />
                                    Status
                                </span>
                                <span className="font-semibold text-emerald-600 flex items-center gap-1.5 flex-shrink-0">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                    Active
                                </span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Right Box: Tabbed Details & Context Sections */}
                <div className="lg:col-span-8 flex flex-col h-full">
                    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 flex flex-col justify-between h-full">
                        
                        {/* Tab Navigation Header */}
                        <div className="flex items-center gap-6 sm:gap-8 border-b border-slate-200 overflow-x-auto scrollbar-hide pb-0 mb-4 sm:mb-5 flex-shrink-0">
                            {tabs.map((tab) => {
                                const isActive = activeTab === tab.id;
                                return (
                                    <button
                                        key={tab.id}
                                        onClick={() => setActiveTab(tab.id)}
                                        className={`pb-2.5 text-xs sm:text-sm whitespace-nowrap transition-colors relative font-medium cursor-pointer ${
                                            isActive
                                                ? 'text-slate-900 font-semibold'
                                                : 'text-slate-500 hover:text-slate-800'
                                        }`}
                                    >
                                        {tab.label}
                                        {isActive && (
                                             <span className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-slate-900 rounded-t-full" />
                                        )}
                                    </button>
                                );
                            })}
                        </div>

                        {/* Tab Content 1: Personal Details */}
                        {activeTab === 'personal' && (
                            <form onSubmit={handleUpdateDetails} className="flex-1 flex flex-col justify-between pt-1">
                                {savedNotice && (
                                    <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-800 flex items-center gap-2 flex-shrink-0 mb-3">
                                        <Check size={15} /> Profile details saved successfully to server database.
                                    </div>
                                )}

                                {saveError && (
                                    <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-800 flex items-center gap-2 flex-shrink-0 mb-3">
                                        <X size={15} /> {saveError}
                                    </div>
                                )}

                                <div className="space-y-4 max-w-3xl">
                                    {/* Row 1: First Name & Last Name */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                        <div>
                                            <div className="flex items-center justify-between mb-1">
                                                <label className="block text-xs font-semibold text-slate-700">
                                                    First Name
                                                </label>
                                            </div>
                                            <input
                                                type="text"
                                                maxLength={50}
                                                value={firstName}
                                                onChange={(e) => setFirstName(e.target.value)}
                                                className={`w-full bg-white border rounded-xl px-3.5 py-2 text-sm text-slate-800 focus:outline-none shadow-sm transition-all ${
                                                    isFirstNameInvalid
                                                        ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/10'
                                                        : 'border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10'
                                                }`}
                                                placeholder="Enter first name"
                                            />
                                            {isFirstNameInvalid && (
                                                <p className="text-[11px] text-rose-600 font-medium mt-1">
                                                    First name cannot exceed 10 words
                                                </p>
                                            )}
                                        </div>

                                        <div>
                                            <div className="flex items-center justify-between mb-1">
                                                <label className="block text-xs font-semibold text-slate-700">
                                                    Last Name
                                                </label>
                                            </div>
                                            <input
                                                type="text"
                                                maxLength={50}
                                                value={lastName}
                                                onChange={(e) => setLastName(e.target.value)}
                                                className={`w-full bg-white border rounded-xl px-3.5 py-2 text-sm text-slate-800 focus:outline-none shadow-sm transition-all ${
                                                    isLastNameInvalid
                                                        ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/10'
                                                        : 'border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10'
                                                }`}
                                                placeholder="Enter last name"
                                            />
                                            {isLastNameInvalid && (
                                                <p className="text-[11px] text-rose-600 font-medium mt-1">
                                                    Last name cannot exceed 10 words
                                                </p>
                                            )}
                                        </div>
                                    </div>

                                    {/* Row 2: Employee ID & Department */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                                Employee ID
                                            </label>
                                            <input
                                                type="text"
                                                maxLength={10}
                                                value={empId}
                                                onChange={(e) => setEmpId(e.target.value)}
                                                className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-slate-800 font-mono focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 shadow-sm transition-all"
                                                placeholder="e.g. EMP-1049"
                                            />
                                        </div>

                                        <div>
                                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                                Department / Designation
                                            </label>
                                            <AutoResizeTextarea
                                                value={department}
                                                onChange={(e) => setDepartment(e.target.value)}
                                                maxLength={100}
                                                minRows={1}
                                                minHeight={38}
                                                className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 shadow-sm transition-all"
                                                placeholder="e.g. Operations & AI Automation"
                                            />
                                        </div>
                                    </div>

                                    {/* Row 3: Email Address & Phone Number */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                                Email Address
                                            </label>
                                            <input
                                                type="email"
                                                value={email}
                                                disabled
                                                readOnly
                                                className="w-full bg-slate-100/90 border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-slate-500 shadow-sm cursor-not-allowed select-none"
                                                placeholder="name@example.com"
                                            />
                                        </div>

                                        <div>
                                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                                Contact Phone
                                            </label>
                                            <input
                                                type="tel"
                                                maxLength={10}
                                                value={phone}
                                                onChange={(e) => setPhone(e.target.value)}
                                                className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 shadow-sm transition-all"
                                                placeholder="e.g. 9876543210"
                                            />
                                        </div>
                                    </div>

                                    {/* Row 4: Time Zone & Office Address */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                                Time Zone
                                            </label>
                                            <div className="relative" ref={tzDropdownRef}>
                                                <button
                                                    type="button"
                                                    onClick={() => setIsTzDropdownOpen(prev => !prev)}
                                                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 shadow-sm flex items-center justify-between cursor-pointer transition-all text-left"
                                                >
                                                    <span className="truncate pr-2 font-medium">
                                                        {TIMEZONE_OPTIONS.find(o => o.value === timezone)?.label || timezone || 'Select Time Zone'}
                                                    </span>
                                                    <ChevronDown size={14} className={`text-slate-400 transition-transform duration-150 flex-shrink-0 ${isTzDropdownOpen ? 'rotate-180 text-blue-600' : ''}`} />
                                                </button>

                                                {isTzDropdownOpen && (
                                                    <div className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white border border-slate-200 rounded-xl shadow-xl p-1 max-h-[190px] overflow-y-auto scrollbar-thin scrollbar-thumb-slate-200 divide-y divide-slate-50">
                                                        {TIMEZONE_OPTIONS.map((opt) => {
                                                             const isSelected = opt.value === timezone;
                                                            return (
                                                                <button
                                                                    key={opt.value}
                                                                    type="button"
                                                                    onClick={() => {
                                                                        handleTimezoneSelect(opt.value);
                                                                        setIsTzDropdownOpen(false);
                                                                    }}
                                                                    className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium transition-colors flex items-center justify-between cursor-pointer ${
                                                                        isSelected
                                                                            ? 'bg-blue-50 text-blue-700 font-semibold'
                                                                            : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                                                                    }`}
                                                                >
                                                                    <span className="truncate">{opt.label}</span>
                                                                    {isSelected && <Check size={14} className="text-blue-600 flex-shrink-0 ml-2" />}
                                                                </button>
                                                            );
                                                        })}
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        <div>
                                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                                Office Location / Address
                                            </label>
                                            <AutoResizeTextarea
                                                value={address}
                                                onChange={(e) => setAddress(e.target.value)}
                                                maxLength={250}
                                                minRows={1}
                                                minHeight={38}
                                                className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 shadow-sm transition-all"
                                                placeholder="e.g. Level 4, Tech Park, Bengaluru"
                                            />
                                        </div>
                                    </div>
                                </div>

                                <div className="flex justify-end pt-3 border-t border-slate-100 flex-shrink-0">
                                    <button
                                        type="submit"
                                        disabled={isSaving || isNameInvalid}
                                        className="px-6 py-2.5 bg-slate-900 hover:bg-black text-white font-semibold text-xs rounded-xl shadow-sm hover:shadow transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                                    >
                                        {isSaving && <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />}
                                        <span>{isSaving ? 'Saving to Database...' : 'Save Profile Information'}</span>
                                    </button>
                                </div>
                            </form>
                        )}

                        {/* Tab Content 2: Change Password with Eye toggles */}
                        {activeTab === 'password' && (
                            <form onSubmit={handleUpdatePassword} autoComplete="off" className="flex-1 flex flex-col justify-between">
                                {/* Dummy hidden fields to prevent Chrome/Edge aggressive credential autofill */}
                                <input type="text" name="fake_username_remembered" style={{ display: 'none' }} tabIndex={-1} autoComplete="username" readOnly />
                                <input type="password" name="fake_password_remembered" style={{ display: 'none' }} tabIndex={-1} autoComplete="current-password" readOnly />

                                <div className="space-y-4 max-w-lg">
                                    {passwordNotice && (
                                        <div className={`p-3 border rounded-xl text-xs font-semibold flex items-center gap-2 ${
                                            passwordNotice.type === 'success' 
                                                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                                                : 'bg-rose-50 border-rose-300 text-rose-900'
                                        }`}>
                                            {passwordNotice.type === 'success' ? <Check size={16} /> : <X size={16} />}
                                            <span>{passwordNotice.text}</span>
                                        </div>
                                    )}

                                    {/* Current Password */}
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                                            Current Password
                                        </label>
                                        <div className="relative">
                                            <input
                                                type={showCurrentPassword ? "text" : "password"}
                                                name="sec_current_pwd"
                                                autoComplete="new-password"
                                                value={currentPassword}
                                                onChange={(e) => setCurrentPassword(e.target.value)}
                                                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 pr-10 text-sm text-slate-900 font-medium focus:outline-none focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10 shadow-sm transition-all"
                                                placeholder="Enter current password"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                                                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 transition-colors p-1 cursor-pointer"
                                                title={showCurrentPassword ? "Hide password" : "Show password"}
                                            >
                                                {showCurrentPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                            </button>
                                        </div>
                                    </div>

                                    {/* New Password */}
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                                            New Password
                                        </label>
                                        <div className="relative">
                                            <input
                                                type={showNewPassword ? "text" : "password"}
                                                name="sec_new_pwd"
                                                autoComplete="new-password"
                                                maxLength={26}
                                                value={newPassword}
                                                onChange={(e) => setNewPassword(e.target.value)}
                                                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 pr-10 text-sm text-slate-900 font-medium focus:outline-none focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10 shadow-sm transition-all"
                                                placeholder="Enter new password"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowNewPassword(!showNewPassword)}
                                                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 transition-colors p-1 cursor-pointer"
                                                title={showNewPassword ? "Hide password" : "Show password"}
                                            >
                                                {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                            </button>
                                        </div>
                                    </div>

                                    {/* Confirm New Password */}
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                                            Confirm New Password
                                        </label>
                                        <div className="relative">
                                            <input
                                                type={showConfirmPassword ? "text" : "password"}
                                                name="sec_confirm_pwd"
                                                autoComplete="new-password"
                                                maxLength={26}
                                                value={confirmPassword}
                                                onChange={(e) => setConfirmPassword(e.target.value)}
                                                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 pr-10 text-sm text-slate-900 font-medium focus:outline-none focus:border-slate-800 focus:ring-2 focus:ring-slate-900/10 shadow-sm transition-all"
                                                placeholder="Re-enter new password"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                                                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 transition-colors p-1 cursor-pointer"
                                                title={showConfirmPassword ? "Hide password" : "Show password"}
                                            >
                                                {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                            </button>
                                        </div>
                                    </div>
                                </div>

                                <div className="flex justify-end pt-3 border-t border-slate-200 flex-shrink-0 mt-4">
                                    <button
                                        type="submit"
                                        disabled={isUpdatingPassword}
                                        className="px-6 py-2.5 bg-slate-900 hover:bg-black text-white font-semibold text-xs rounded-xl shadow-sm hover:shadow transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                                    >
                                        {isUpdatingPassword && <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />}
                                        <span>{isUpdatingPassword ? 'Updating...' : 'Update Password'}</span>
                                    </button>
                                </div>
                            </form>
                        )}

                        {/* Tab Content 3: Access Controls */}
                        {activeTab === 'access' && (
                            <div className="space-y-3.5 flex-1 overflow-y-auto pr-1">
                                {/* Assigned Role Card */}
                                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                                    <div className="flex items-center gap-2 mb-1">
                                        <Shield className="text-slate-700" size={15} />
                                        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700">Assigned Role</h4>
                                    </div>
                                    <p className="text-sm font-semibold text-slate-900">{roleLabel}</p>
                                    <p className="text-xs text-slate-600 font-normal mt-0.5">
                                        Granted administrative permissions to manage tenant documents, workflows, and settings.
                                    </p>
                                </div>

                                {/* Organization Context Table */}
                                <div>
                                    <div className="flex items-center gap-1.5 mb-1.5">
                                        <Building2 size={13} className="text-slate-600" />
                                        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-700">
                                            Organization Context
                                        </h4>
                                    </div>
                                    <div className="border border-slate-200 rounded-xl overflow-hidden shadow-sm bg-white">
                                        <table className="w-full text-left text-xs">
                                            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[10px]">
                                                <tr>
                                                    <th className="py-2.5 px-3.5">Organization Name</th>
                                                    <th className="py-2.5 px-3.5">Database</th>
                                                    <th className="py-2.5 px-3.5">Tenant ID</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100 text-slate-800">
                                                <tr className="bg-white">
                                                    <td className="py-2.5 px-3.5 font-semibold text-slate-900">
                                                        {user?.org_name || user?.org_display_name || organisation?.name || 'saudi'}
                                                    </td>
                                                    <td className="py-2.5 px-3.5 font-mono text-[11px] text-slate-600">
                                                        {user?.org_db || 'scanify_tenant_saudi'}
                                                    </td>
                                                    <td className="py-2.5 px-3.5 font-mono font-medium text-slate-700">
                                                        {user?.orgId || user?.org_id || '5'}
                                                    </td>
                                                </tr>
                                            </tbody>
                                        </table>
                                    </div>
                                </div>

                                {/* Current Session Table */}
                                <div>
                                    <div className="flex items-center gap-1.5 mb-1.5">
                                        <Globe size={13} className="text-slate-600" />
                                        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-700">
                                            Current Session
                                        </h4>
                                    </div>
                                    <div className="border border-slate-200 rounded-xl overflow-hidden shadow-sm bg-white">
                                        <table className="w-full text-left text-xs">
                                            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[10px]">
                                                <tr>
                                                    <th className="py-2.5 px-3.5">Full Name</th>
                                                    <th className="py-2.5 px-3.5">Tenant Display</th>
                                                    <th className="py-2.5 px-3.5">Session Email</th>
                                                    <th className="py-2.5 px-3.5">Timezone</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100 text-slate-800">
                                                <tr className="bg-white">
                                                    <td className="py-2.5 px-3.5 font-semibold text-slate-900">
                                                        {rawFullName}
                                                    </td>
                                                    <td className="py-2.5 px-3.5 text-slate-700 font-medium">
                                                        {user?.org_display_name || organisation?.display_name || user?.org_name || 'saudi'}
                                                    </td>
                                                    <td className="py-2.5 px-3.5 text-slate-600">
                                                        {user?.email || '—'}
                                                    </td>
                                                    <td className="py-2.5 px-3.5 font-medium text-slate-700">
                                                        {user?.org_timezone || timezone || 'Asia/Kolkata'}
                                                    </td>
                                                </tr>
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Tab Content 4: Privacy Policy */}
                        {activeTab === 'privacy' && (
                            <div className="space-y-3.5 flex-1 text-xs text-slate-700 font-normal leading-relaxed overflow-hidden">
                                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-900">Tenant Data Isolation</h4>
                                    <p className="text-slate-600 font-normal leading-relaxed">
                                        Your account operates inside a dedicated, cryptographically isolated multi-tenant boundary. Document records, OCR processing pipelines, and AI agent inferences are strictly scoped to your tenant database.
                                    </p>
                                </div>
                                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-900">Audit & Session Logging</h4>
                                    <p className="text-slate-600 font-normal leading-relaxed">
                                        All administrative operations, signature updates, and data exports are recorded into immutable audit trails accessible under System Logs.
                                    </p>
                                </div>
                            </div>
                        )}

                        {/* Tab Content 5: E-Signature with Senior SignaturePad integration */}
                        {activeTab === 'signature' && (
                            <div className="space-y-3 flex-1 flex flex-col justify-center">
                                {savedSignature ? (
                                    <div className="p-4 border border-slate-200 rounded-2xl bg-white shadow-sm flex flex-col items-center justify-center text-center">
                                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-700 mb-2">
                                            Active Registered E-Signature
                                        </p>
                                        <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 mb-2.5 max-w-sm w-full flex items-center justify-center min-h-[90px]">
                                            <img 
                                                src={savedSignature} 
                                                alt="User Signature" 
                                                className="max-h-16 max-w-full object-contain" 
                                            />
                                        </div>
                                        <div className="flex flex-wrap items-center justify-center gap-2.5">
                                            <button
                                                type="button"
                                                onClick={() => setShowSignatureModal(true)}
                                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-900 hover:bg-black text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer"
                                            >
                                                <Edit3 size={13} />
                                                <span>Open Signature Pad</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={handleRemoveSignature}
                                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-semibold transition-all cursor-pointer"
                                            >
                                                <Trash2 size={13} />
                                                <span>Delete</span>
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="p-5 border-2 border-dashed border-slate-300 rounded-2xl bg-slate-50/50 flex flex-col items-center justify-center text-center py-6">
                                        <FileSignature size={32} className="text-slate-600 mb-1.5 stroke-[1.8]" />
                                        <h4 className="text-sm font-semibold text-slate-900">No Signature Found</h4>
                                        <p className="text-xs text-slate-600 font-normal mt-0.5 max-w-sm">
                                            Draw or create your digital signature to register it for automated document signing and approval workflows.
                                        </p>
                                        <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5">
                                            <button
                                                type="button"
                                                onClick={() => setShowSignatureModal(true)}
                                                className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-black text-white rounded-xl text-xs font-semibold shadow-md transition-all cursor-pointer"
                                            >
                                                <Edit3 size={14} />
                                                <span>Create Signature</span>
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                    </div>
                </div>

            </div>

            {/* Senior E-Signature Modal (Untouched SignaturePad Component) */}
            {showSignatureModal && (
                <SignaturePad 
                    onSave={handleSaveSignature}
                    onClose={() => setShowSignatureModal(false)}
                />
            )}

            {/* Image Crop Modal (Dual-Mode: Avatar & Banner) */}
            {isCropOpen && imageMeta && (
                <div className="fixed inset-0 z-[200] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-5 space-y-3.5 border border-slate-100 animate-in fade-in zoom-in-95 duration-150">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                            <h3 className="text-base font-bold text-slate-900">
                                {cropMode === 'banner' ? 'Edit & Crop Cover Banner' : 'User Profile Photo'}
                            </h3>
                            <button
                                type="button"
                                onClick={() => {
                                    setIsCropOpen(false);
                                    setImageMeta(null);
                                }}
                                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        {/* Interactive Dual-Layer Crop Viewport (Smooth Pointer Dragging) */}
                        <div 
                            className={`relative ${cropMode === 'banner' ? 'w-full h-48' : 'w-64 h-64'} mx-auto overflow-hidden bg-slate-950 rounded-2xl flex items-center justify-center cursor-grab active:cursor-grabbing select-none touch-none`}
                            onPointerDown={handleCropPointerDown}
                        >
                            {/* Blurred Ambient Background Layer */}
                            <img 
                                src={imageMeta.src}
                                alt="Ambient preview"
                                className="absolute inset-0 w-full h-full object-cover filter blur-md opacity-35 scale-110 pointer-events-none"
                            />

                            {/* Crisp Foreground Transformed Image */}
                            <img 
                                src={imageMeta.src}
                                alt="Crop preview"
                                className="pointer-events-none select-none transition-transform duration-75 relative z-10"
                                style={{
                                    width: `${imageMeta.naturalWidth * imageMeta.fitScale}px`,
                                    height: `${imageMeta.naturalHeight * imageMeta.fitScale}px`,
                                    transform: `translate(${cropOffset.x}px, ${cropOffset.y}px) rotate(${cropRotation}deg) scale(${cropZoom})`,
                                    transformOrigin: 'center center'
                                }}
                            />

                            {/* Aperture Guide & Dimmed Overlay */}
                            {cropMode === 'banner' ? (
                                <>
                                    <div className="absolute inset-0 pointer-events-none z-20 bg-black/40" />
                                    <div className="absolute w-[360px] max-w-[92%] h-[120px] rounded-xl border-2 border-white/90 pointer-events-none shadow-2xl z-30 ring-1 ring-black/20" />
                                </>
                            ) : (
                                <>
                                    <div 
                                        className="absolute inset-0 pointer-events-none z-20"
                                        style={{
                                            background: 'radial-gradient(circle 100px at center, transparent 99px, rgba(0, 0, 0, 0.55) 100px)'
                                        }}
                                    />
                                    <div className="absolute w-[200px] h-[200px] rounded-full border-2 border-white/80 pointer-events-none shadow-sm z-30" />
                                </>
                            )}
                        </div>

                        {/* Controls: Rotate Left | Zoom Slider | Rotate Right */}
                        <div className="flex items-center justify-center gap-3 pt-0.5">
                            <button
                                type="button"
                                onClick={() => setCropRotation(r => (r - 90 + 360) % 360)}
                                className="w-9 h-9 rounded-full bg-white shadow-md border border-slate-200/90 flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-all cursor-pointer"
                                title="Rotate 90° Left"
                            >
                                <RotateCcw size={15} />
                            </button>

                            <div className="flex items-center gap-2.5 bg-white border border-slate-200/90 shadow-md rounded-full px-4 py-1">
                                <button
                                    type="button"
                                    onClick={() => setCropZoom(z => Math.max(0.4, parseFloat((z - 0.1).toFixed(2))))}
                                    className="text-slate-500 hover:text-slate-800 p-0.5 cursor-pointer transition-colors"
                                    title="Zoom out"
                                >
                                    <Minus size={13} />
                                </button>
                                <input
                                    type="range"
                                    min="0.4"
                                    max="3"
                                    step="0.05"
                                    value={cropZoom}
                                    onChange={(e) => setCropZoom(parseFloat(e.target.value))}
                                    className="w-32 accent-emerald-500 h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer"
                                />
                                <button
                                    type="button"
                                    onClick={() => setCropZoom(z => Math.min(3, parseFloat((z + 0.1).toFixed(2))))}
                                    className="text-slate-500 hover:text-slate-800 p-0.5 cursor-pointer transition-colors"
                                    title="Zoom in"
                                >
                                    <Plus size={13} />
                                </button>
                            </div>

                            <button
                                type="button"
                                onClick={() => setCropRotation(r => (r + 90) % 360)}
                                className="w-9 h-9 rounded-full bg-white shadow-md border border-slate-200/90 flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-all cursor-pointer"
                                title="Rotate 90° Right"
                            >
                                <RotateCw size={15} />
                            </button>
                        </div>

                        {/* Visibility Notice Subtext */}
                        <div className="text-center text-xs text-slate-500 pt-0.5 font-medium">
                            {cropMode === 'banner' ? (
                                'Custom cover banner is displayed on your personal profile hero.'
                            ) : (
                                <>
                                    Who can view your profile picture? <span className="text-blue-600 font-bold">Employees of my organization</span>
                                </>
                            )}
                        </div>

                        {/* Action Buttons (Update in Emerald Green & Cancel) */}
                        <div className="flex items-center justify-end gap-2.5 pt-2.5 border-t border-slate-100">
                            <button
                                type="button"
                                onClick={handleApplyCrop}
                                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-sm transition-all cursor-pointer"
                            >
                                Update
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setIsCropOpen(false);
                                    setImageMeta(null);
                                }}
                                className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer"
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
