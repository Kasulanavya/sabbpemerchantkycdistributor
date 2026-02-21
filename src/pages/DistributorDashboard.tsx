'use client';

import { useState, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/lib/supabase';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { Calendar, Users, CheckCircle, XCircle, MessageSquare, Settings, LogOut, Menu, X } from 'lucide-react';

type PayoutConfig = {
    settlement_frequency: string;
    minimum_payout_amount: number;
    notes: string;
};

type AadhaarConfig = {
    verification_level: string;
    notes: string;
};

type ProductConfigRow = {
    product_type: string;
    settlement_frequency: string;
    minimum_payout_amount: number;
    notes: string;
};

export default function DistributorDashboard() {
    const navigate = useNavigate();
    const { toast } = useToast();

    // Tab state
    const [activeTab, setActiveTab] = useState('dashboard');

    // Data states
    const [merchants, setMerchants] = useState<any[]>([]);
    const [stats, setStats] = useState<any>(null);
    const [distributorId, setDistributorId] = useState<string | null>(null);

    // UI states
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [filterStatus, setFilterStatus] = useState('all');
    const [inviteDialogOpen, setInviteDialogOpen] = useState(false);
    const [inviteData, setInviteData] = useState({ name: '', mobile: '', email: '' });
    const [sending, setSending] = useState(false);
    const [sidebarOpen, setSidebarOpen] = useState(true);

    // Create Merchant form states
    const [createMerchantForm, setCreateMerchantForm] = useState({
        full_name: '',
        mobile_number: '',
        email: '',
        business_name: '',
        entity_type: 'sole_proprietor',
        pan_number: '',
        gst_number: '',
    });

    // Payout config state
    const [payoutForm, setPayoutForm] = useState<PayoutConfig>({
        settlement_frequency: 'daily',
        minimum_payout_amount: 0,
        notes: '',
    });
    const [savingPayout, setSavingPayout] = useState(false);

    // Aadhaar config state
    const [aadhaarForm, setAadhaarForm] = useState<AadhaarConfig>({
        verification_level: 'basic',
        notes: '',
    });
    const [savingAadhaar, setSavingAadhaar] = useState(false);

    // Utility function to extract error message
    const getErrorMessage = (error: any): string => {
        if (typeof error === 'string') return error;
        if (error?.message) return error.message;
        if (error?.details) return error.details;
        return 'An unknown error occurred';
    };

    // Fetch dashboard data
    const fetchDashboardData = useCallback(async () => {
        try {
            setLoading(true);
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) {
                navigate('/auth');
                return;
            }

            setDistributorId(user.id);

            // Fetch merchant profiles
            const { data: merchantsData, error: merchantsError } = await supabase
                .from('merchant_profiles')
                .select('*')
                .eq('distributor_id', user.id);

            if (merchantsError) throw merchantsError;
            setMerchants(merchantsData || []);

            // Calculate stats
            const total_merchants = merchantsData?.length || 0;
            const pending_count = merchantsData?.filter((m: any) => m.onboarding_status === 'pending')?.length || 0;
            const approved_count = merchantsData?.filter((m: any) => m.onboarding_status === 'approved')?.length || 0;
            const rejected_count = merchantsData?.filter((m: any) => m.onboarding_status === 'rejected')?.length || 0;

            setStats({ total_merchants, pending_count, approved_count, rejected_count });
        } catch (error) {
            console.error('Error fetching dashboard data:', error);
            toast({
                title: 'Error',
                description: getErrorMessage(error),
                variant: 'destructive',
            });
        } finally {
            setLoading(false);
        }
    }, [navigate, toast]);

    // Handle create merchant
    const handleCreateMerchant = useCallback(async () => {
        try {
            if (!createMerchantForm.full_name || !createMerchantForm.mobile_number || !createMerchantForm.email) {
                toast({
                    title: 'Error',
                    description: 'Full name, email, and mobile are required',
                    variant: 'destructive',
                });
                return;
            }

            if (!createMerchantForm.email.includes('@')) {
                toast({
                    title: 'Error',
                    description: 'Please enter a valid email',
                    variant: 'destructive',
                });
                return;
            }

            // Generate a temporary password
            const tempPassword = Math.random().toString(36).slice(-12);

            // Call backend to create merchant auth user
            const { data: { user } } = await supabase.auth.getUser();
            if (!user?.id) {
                toast({
                    title: 'Error',
                    description: 'Not authenticated',
                    variant: 'destructive',
                });
                return;
            }

            const { data: sessionData } = await supabase.auth.getSession();
            const token = sessionData?.session?.access_token;

            if (!token) {
                toast({
                    title: 'Error',
                    description: 'Session token not available',
                    variant: 'destructive',
                });
                return;
            }

            const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:8888';
            const url = `${backendUrl}/api/distributor/create-merchant`;
            
            console.log('🔵 Creating merchant with:', {
                backendUrl,
                url,
                email: createMerchantForm.email,
                fullName: createMerchantForm.full_name,
            });

            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                },
                body: JSON.stringify({
                    email: createMerchantForm.email,
                    password: tempPassword,
                    fullName: createMerchantForm.full_name,
                    mobileNumber: createMerchantForm.mobile_number,
                    distributorId: user.id,
                    businessName: createMerchantForm.business_name || null,
                    entityType: createMerchantForm.entity_type,
                    panNumber: createMerchantForm.pan_number || null,
                    gstNumber: createMerchantForm.gst_number || null,
                }),
            });

            console.log('✅ Response status:', response.status);

            if (!response.ok) {
                const errorData = await response.json();
                console.error('❌ API error:', errorData);
                throw new Error(errorData.error?.message || `Failed to create merchant: ${response.statusText}`);
            }

            const result = await response.json();
            const { merchantUserId, merchantProfileId } = result.data;

            console.log('✅ Merchant created:', { merchantUserId, merchantProfileId });

            toast({
                title: 'Success',
                description: 'Merchant account created. Redirecting to onboarding...',
            });

            // Navigate to distributor merchant onboarding with merchant data
            navigate('/distributor/merchant-onboarding', {
                state: {
                    merchantUserId,
                    merchantEmail: createMerchantForm.email,
                    merchantPassword: tempPassword,
                    merchantName: createMerchantForm.full_name,
                    distributorId: user.id,
                    merchantProfileId,
                },
            });
        } catch (error) {
            console.error('❌ Error creating merchant:', error);
            const message = error instanceof Error ? error.message : String(error);
            toast({
                title: 'Error',
                description: message || 'Failed to create merchant. Make sure backend is running.',
                variant: 'destructive',
            });
        }
    }, [createMerchantForm, navigate, toast]);

    // Handle send invitation
    const handleSendInvitation = useCallback(async () => {
        try {
            if (!inviteData.name || !inviteData.mobile || !inviteData.email) {
                toast({
                    title: 'Error',
                    description: 'Please fill in all invitation fields',
                    variant: 'destructive',
                });
                return;
            }

            setSending(true);
            const invitationToken = crypto.randomUUID();

            const { error } = await supabase.from('merchant_invitations').insert([
                {
                    distributor_id: distributorId,
                    merchant_name: inviteData.name,
                    merchant_mobile: inviteData.mobile,
                    merchant_email: inviteData.email,
                    invitation_token: invitationToken,
                    status: 'pending',
                    sent_via: 'link',
                },
            ]);

            if (error) throw error;

            const invitationLink = `${window.location.origin}/invite/${invitationToken}`;
            
            toast({
                title: 'Success',
                description: `Invitation created. Share this link: ${invitationLink}`,
            });

            setInviteDialogOpen(false);
            setInviteData({ name: '', mobile: '', email: '' });
        } catch (error) {
            console.error('Error sending invitation:', error);
            toast({
                title: 'Error',
                description: getErrorMessage(error),
                variant: 'destructive',
            });
        } finally {
            setSending(false);
        }
    }, [inviteData, distributorId, toast]);

    // Handle payout configuration
    const handleSavePayoutConfig = useCallback(async () => {
        try {
            if (!distributorId) return;

            setSavingPayout(true);
            const { error } = await supabase.from('distributor_configs').upsert(
                [
                    {
                        distributor_id: distributorId,
                        config_type: 'payout',
                        config_data: payoutForm,
                    },
                ],
                { onConflict: 'distributor_id,config_type' }
            );

            if (error) throw error;

            toast({
                title: 'Success',
                description: 'Payout configuration saved',
            });
        } catch (error) {
            console.error('Error saving payout config:', error);
            toast({
                title: 'Error',
                description: getErrorMessage(error),
                variant: 'destructive',
            });
        } finally {
            setSavingPayout(false);
        }
    }, [payoutForm, distributorId, toast]);

    // Handle Aadhaar configuration
    const handleSaveAadhaarConfig = useCallback(async () => {
        try {
            if (!distributorId) return;

            setSavingAadhaar(true);
            const { error } = await supabase.from('distributor_configs').upsert(
                [
                    {
                        distributor_id: distributorId,
                        config_type: 'aadhaar',
                        config_data: aadhaarForm,
                    },
                ],
                { onConflict: 'distributor_id,config_type' }
            );

            if (error) throw error;

            toast({
                title: 'Success',
                description: 'Aadhaar configuration saved',
            });
        } catch (error) {
            console.error('Error saving Aadhaar config:', error);
            toast({
                title: 'Error',
                description: getErrorMessage(error),
                variant: 'destructive',
            });
        } finally {
            setSavingAadhaar(false);
        }
    }, [aadhaarForm, distributorId, toast]);

    // Handle logout
    const handleLogout = useCallback(async () => {
        try {
            const { error } = await supabase.auth.signOut();
            if (error) throw error;
            navigate('/auth');
        } catch (error) {
            console.error('Error logging out:', error);
            toast({
                title: 'Error',
                description: getErrorMessage(error),
                variant: 'destructive',
            });
        }
    }, [navigate, toast]);

    useEffect(() => {
        fetchDashboardData();
    }, [fetchDashboardData]);

    const filteredMerchants = merchants.filter(m => {
        const matchesSearch = m.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                             m.business_name?.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesFilter = filterStatus === 'all' || m.onboarding_status === filterStatus;
        return matchesSearch && matchesFilter;
    });

    const chartData = [
        { name: 'Pending', value: stats?.pending_count || 0 },
        { name: 'Approved', value: stats?.approved_count || 0 },
        { name: 'Rejected', value: stats?.rejected_count || 0 },
    ];

    const menuItems = [
        { id: 'dashboard', label: 'Dashboard', icon: 'chart' },
        { id: 'create-merchant', label: 'Create Merchant', icon: 'users' },
        { id: 'invitations', label: 'Invitations', icon: 'mail' },
        { id: 'payments', label: 'Payment Products', icon: 'settings', hasSubmenu: true },
        { id: 'settings', label: 'Settings', icon: 'settings' },
    ];

    return (
        <div className="flex h-screen bg-gray-50">
            {/* Sidebar */}
            <div className={`${sidebarOpen ? 'w-64' : 'w-20'} bg-white border-r border-gray-200 transition-all duration-300 flex flex-col`}>
                <div className="p-6 border-b border-gray-200 flex items-center justify-between">
                    {sidebarOpen && <h1 className="text-xl font-bold text-gray-900">Dashboard</h1>}
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setSidebarOpen(!sidebarOpen)}
                    >
                        {sidebarOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
                    </Button>
                </div>

                <nav className="flex-1 px-3 py-6 space-y-2">
                    {menuItems.map(item => (
                        <button
                            key={item.id}
                            onClick={() => setActiveTab(item.id)}
                            className={`w-full flex items-center gap-3 px-4 py-2 rounded-lg transition-colors ${
                                activeTab === item.id
                                    ? 'bg-blue-50 text-blue-600 font-medium'
                                    : 'text-gray-700 hover:bg-gray-100'
                            }`}
                        >
                            {item.id === 'chart' && <BarChart className="h-4 w-4" />}
                            {item.id === 'users' && <Users className="h-4 w-4" />}
                            {item.id === 'mail' && <MessageSquare className="h-4 w-4" />}
                            {item.id === 'settings' && <Settings className="h-4 w-4" />}
                            {sidebarOpen && <span>{item.label}</span>}
                        </button>
                    ))}
                </nav>

                <div className="p-3 border-t border-gray-200">
                    <Button
                        variant="outline"
                        className="w-full"
                        onClick={handleLogout}
                    >
                        {sidebarOpen ? (
                            <>
                                <LogOut className="h-4 w-4 mr-2" />
                                Logout
                            </>
                        ) : (
                            <LogOut className="h-4 w-4" />
                        )}
                    </Button>
                </div>
            </div>

            {/* Main Content */}
            <div className="flex-1 overflow-auto">
                <div className="p-8 space-y-8">
                    {/* Dashboard Tab */}
                    {activeTab === 'dashboard' && (
                        <div className="space-y-8">
                            <div>
                                <h2 className="text-3xl font-bold text-gray-900">Dashboard</h2>
                                <p className="text-gray-600">Welcome to your distributor dashboard</p>
                            </div>

                            {/* Stats Cards */}
                            {stats && (
                                <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                                    <Card>
                                        <CardContent className="pt-6">
                                            <div className="flex items-center justify-between">
                                                <div>
                                                    <p className="text-gray-600 text-sm font-medium">Total Merchants</p>
                                                    <p className="text-3xl font-bold text-gray-900">{stats.total_merchants}</p>
                                                </div>
                                                <Users className="h-8 w-8 text-blue-500" />
                                            </div>
                                        </CardContent>
                                    </Card>
                                    <Card>
                                        <CardContent className="pt-6">
                                            <div className="flex items-center justify-between">
                                                <div>
                                                    <p className="text-gray-600 text-sm font-medium">Pending</p>
                                                    <p className="text-3xl font-bold text-gray-900">{stats.pending_count}</p>
                                                </div>
                                                <Calendar className="h-8 w-8 text-yellow-500" />
                                            </div>
                                        </CardContent>
                                    </Card>
                                    <Card>
                                        <CardContent className="pt-6">
                                            <div className="flex items-center justify-between">
                                                <div>
                                                    <p className="text-gray-600 text-sm font-medium">Approved</p>
                                                    <p className="text-3xl font-bold text-gray-900">{stats.approved_count}</p>
                                                </div>
                                                <CheckCircle className="h-8 w-8 text-green-500" />
                                            </div>
                                        </CardContent>
                                    </Card>
                                    <Card>
                                        <CardContent className="pt-6">
                                            <div className="flex items-center justify-between">
                                                <div>
                                                    <p className="text-gray-600 text-sm font-medium">Rejected</p>
                                                    <p className="text-3xl font-bold text-gray-900">{stats.rejected_count}</p>
                                                </div>
                                                <XCircle className="h-8 w-8 text-red-500" />
                                            </div>
                                        </CardContent>
                                    </Card>
                                </div>
                            )}

                            {/* Chart */}
                            <Card>
                                <CardHeader>
                                    <CardTitle>Merchant Status Overview</CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <ResponsiveContainer width="100%" height={300}>
                                        <BarChart data={chartData}>
                                            <CartesianGrid strokeDasharray="3 3" />
                                            <XAxis dataKey="name" />
                                            <YAxis />
                                            <Tooltip />
                                            <Bar dataKey="value" fill="#3b82f6" />
                                        </BarChart>
                                    </ResponsiveContainer>
                                </CardContent>
                            </Card>

                            {/* Merchants List */}
                            <Card>
                                <CardHeader>
                                    <CardTitle>Merchants</CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <div className="space-y-4">
                                        <div className="flex gap-4">
                                            <Input
                                                placeholder="Search merchants..."
                                                value={searchTerm}
                                                onChange={(e) => setSearchTerm(e.target.value)}
                                                className="flex-1"
                                            />
                                            <Select value={filterStatus} onValueChange={setFilterStatus}>
                                                <SelectTrigger className="w-40">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="all">All Status</SelectItem>
                                                    <SelectItem value="pending">Pending</SelectItem>
                                                    <SelectItem value="approved">Approved</SelectItem>
                                                    <SelectItem value="rejected">Rejected</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>

                                        <div className="divide-y">
                                            {filteredMerchants.map(merchant => (
                                                <div key={merchant.id} className="py-4 flex items-center justify-between">
                                                    <div>
                                                        <p className="font-medium text-gray-900">{merchant.full_name}</p>
                                                        <p className="text-sm text-gray-600">{merchant.business_name}</p>
                                                    </div>
                                                    <div className="flex items-center gap-4">
                                                        <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                                                            merchant.onboarding_status === 'approved' ? 'bg-green-100 text-green-800' :
                                                            merchant.onboarding_status === 'rejected' ? 'bg-red-100 text-red-800' :
                                                            'bg-yellow-100 text-yellow-800'
                                                        }`}>
                                                            {merchant.onboarding_status}
                                                        </span>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        </div>
                    )}

                    {/* Create Merchant Tab */}
                    {activeTab === 'create-merchant' && (
                        <div className="space-y-6">
                            <div>
                                <h2 className="text-3xl font-bold text-gray-900">Create Merchant</h2>
                                <p className="text-gray-600">Add a new merchant to your network</p>
                            </div>

                            <Card>
                                <CardContent className="pt-6">
                                    <div className="space-y-4">
                                        <Input
                                            placeholder="Full Name"
                                            value={createMerchantForm.full_name}
                                            onChange={(e) => setCreateMerchantForm({ ...createMerchantForm, full_name: e.target.value })}
                                        />
                                        <Input
                                            placeholder="Mobile Number"
                                            type="tel"
                                            value={createMerchantForm.mobile_number}
                                            onChange={(e) => setCreateMerchantForm({ ...createMerchantForm, mobile_number: e.target.value })}
                                        />
                                        <Input
                                            placeholder="Email"
                                            type="email"
                                            value={createMerchantForm.email}
                                            onChange={(e) => setCreateMerchantForm({ ...createMerchantForm, email: e.target.value })}
                                        />
                                        <Input
                                            placeholder="Business Name"
                                            value={createMerchantForm.business_name}
                                            onChange={(e) => setCreateMerchantForm({ ...createMerchantForm, business_name: e.target.value })}
                                        />
                                        <Select value={createMerchantForm.entity_type} onValueChange={(value) => setCreateMerchantForm({ ...createMerchantForm, entity_type: value })}>
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="sole_proprietor">Sole Proprietor</SelectItem>
                                                <SelectItem value="partnership">Partnership</SelectItem>
                                                <SelectItem value="pvt_ltd">Pvt Ltd</SelectItem>
                                                <SelectItem value="llp">LLP</SelectItem>
                                                <SelectItem value="ngo">NGO</SelectItem>
                                                <SelectItem value="trust">Trust</SelectItem>
                                            </SelectContent>
                                        </Select>
                                        <Input
                                            placeholder="PAN Number"
                                            value={createMerchantForm.pan_number}
                                            onChange={(e) => setCreateMerchantForm({ ...createMerchantForm, pan_number: e.target.value })}
                                        />
                                        <Input
                                            placeholder="GST Number"
                                            value={createMerchantForm.gst_number}
                                            onChange={(e) => setCreateMerchantForm({ ...createMerchantForm, gst_number: e.target.value })}
                                        />
                                        <Button onClick={handleCreateMerchant} className="w-full">Create Merchant</Button>
                                    </div>
                                </CardContent>
                            </Card>
                        </div>
                    )}

                    {/* Invitations Tab */}
                    {activeTab === 'invitations' && (
                        <div className="space-y-6">
                            <div className="flex items-center justify-between">
                                <div>
                                    <h2 className="text-3xl font-bold text-gray-900">Send Invitations</h2>
                                    <p className="text-gray-600">Invite merchants to join your network</p>
                                </div>
                                <Button onClick={() => setInviteDialogOpen(true)}>Send Invitation</Button>
                            </div>

                            {inviteDialogOpen && (
                                <Card>
                                    <CardContent className="pt-6">
                                        <div className="space-y-4">
                                            <Input
                                                placeholder="Merchant Name"
                                                value={inviteData.name}
                                                onChange={(e) => setInviteData({ ...inviteData, name: e.target.value })}
                                            />
                                            <Input
                                                placeholder="Mobile Number"
                                                value={inviteData.mobile}
                                                onChange={(e) => setInviteData({ ...inviteData, mobile: e.target.value })}
                                            />
                                            <Input
                                                placeholder="Email"
                                                type="email"
                                                value={inviteData.email}
                                                onChange={(e) => setInviteData({ ...inviteData, email: e.target.value })}
                                            />
                                            <div className="flex gap-2">
                                                <Button onClick={handleSendInvitation} disabled={sending} className="flex-1">
                                                    {sending ? 'Sending...' : 'Send Invitation'}
                                                </Button>
                                                <Button variant="outline" onClick={() => setInviteDialogOpen(false)}>
                                                    Cancel
                                                </Button>
                                            </div>
                                        </div>
                                    </CardContent>
                                </Card>
                            )}
                        </div>
                    )}

                    {/* Payment Products Tab */}
                    {activeTab === 'payments' && (
                        <div className="space-y-6">
                            <div>
                                <h2 className="text-3xl font-bold text-gray-900">Payment Products</h2>
                                <p className="text-gray-600">Configure payment settlement and Aadhaar verification</p>
                            </div>

                            {/* Payout Configuration */}
                            <Card>
                                <CardHeader>
                                    <CardTitle>Payout Configuration</CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-4">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-2">Settlement Frequency</label>
                                        <Select value={payoutForm.settlement_frequency} onValueChange={(value) => setPayoutForm({ ...payoutForm, settlement_frequency: value })}>
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="daily">Daily</SelectItem>
                                                <SelectItem value="weekly">Weekly</SelectItem>
                                                <SelectItem value="monthly">Monthly</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-2">Minimum Payout Amount</label>
                                        <Input
                                            type="number"
                                            value={payoutForm.minimum_payout_amount}
                                            onChange={(e) => setPayoutForm({ ...payoutForm, minimum_payout_amount: parseFloat(e.target.value) || 0 })}
                                            placeholder="Enter minimum payout amount"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-2">Notes</label>
                                        <Textarea
                                            value={payoutForm.notes}
                                            onChange={(e) => setPayoutForm({ ...payoutForm, notes: e.target.value })}
                                            placeholder="Any additional payout notes..."
                                        />
                                    </div>
                                    <Button onClick={handleSavePayoutConfig} disabled={savingPayout} className="w-full">
                                        {savingPayout ? 'Saving...' : 'Save Payout Configuration'}
                                    </Button>
                                </CardContent>
                            </Card>

                            {/* Aadhaar Configuration */}
                            <Card>
                                <CardHeader>
                                    <CardTitle>Aadhaar Configuration</CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-4">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-2">Verification Level</label>
                                        <Select value={aadhaarForm.verification_level} onValueChange={(value) => setAadhaarForm({ ...aadhaarForm, verification_level: value })}>
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="basic">Basic</SelectItem>
                                                <SelectItem value="advanced">Advanced</SelectItem>
                                                <SelectItem value="full">Full</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-2">Notes</label>
                                        <Textarea
                                            id="aadhaar_notes"
                                            value={aadhaarForm.notes}
                                            onChange={(e) => setAadhaarForm({ ...aadhaarForm, notes: e.target.value })}
                                            placeholder="Any additional notes about Aadhaar validation..."
                                        />
                                    </div>
                                    <Button onClick={handleSaveAadhaarConfig} disabled={savingAadhaar} className="w-full">
                                        {savingAadhaar ? 'Saving...' : 'Save Aadhaar Configuration'}
                                    </Button>
                                </CardContent>
                            </Card>
                        </div>
                    )}

                </div>
            </div>
        </div>
    );
}
