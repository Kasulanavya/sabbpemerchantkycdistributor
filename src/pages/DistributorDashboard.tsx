// src/pages/DistributorDashboard.tsx
import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { Send, Users, CheckCircle, XCircle, Clock, Search, LogOut, Plus, CreditCard, Smartphone, Wallet, LayoutDashboard } from 'lucide-react';

interface MerchantData {
    id: string;
    full_name: string;
    mobile_number: string;
    entity_type: string;
    onboarding_status: string;
    created_at: string;
    rejection_reason?: string;
    distributor_id?: string;
    invitation_token?: string;
}

interface StatsData {
    total_merchants: number;
    pending_count: number;
    approved_count: number;
    rejected_count: number;
    verified_count: number;
    company_name?: string;
    distributor_id?: string;
}

interface TransactionData {
    id: string;
    merchant_id: string;
    merchant_name: string;
    amount: number;
    status: string;
    transaction_date: string;
    payment_method: string;
}

export default function DistributorDashboard() {
    const navigate = useNavigate();
    const { toast } = useToast();

    // Tab state
    const [activeTab, setActiveTab] = useState('dashboard');

    // Data states
    const [merchants, setMerchants] = useState<MerchantData[]>([]);
    const [transactions, setTransactions] = useState<TransactionData[]>([]);
    const [stats, setStats] = useState<StatsData | null>(null);
    const [distributorId, setDistributorId] = useState<string | null>(null);

    // UI states
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [filterStatus, setFilterStatus] = useState('all');
    const [inviteDialogOpen, setInviteDialogOpen] = useState(false);
    const [inviteData, setInviteData] = useState({ name: '', mobile: '' });
    const [sending, setSending] = useState(false);

    // Create Merchant form states
    const [createMerchantForm, setCreateMerchantForm] = useState({
        full_name: '',
        mobile_number: '',
        email: '',
        business_name: '',
        entity_type: 'sole_proprietor',
        pan_number: '',
        gst_number: ''
    });
    const [creatingMerchant, setCreatingMerchant] = useState(false);

    // Payment Products form states
    const [payoutForm, setPayoutForm] = useState({
        active: false,
        settlement_frequency: 'daily',
        minimum_payout: '1000',
        notes: ''
    });

    const [aadhaarForm, setAadhaarForm] = useState({
        active: false,
        verification_level: 'ekyc',
        notes: ''
    });

    useEffect(() => {
        fetchDashboardData();
    }, []);

    const fetchDashboardData = async () => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            setDistributorId(user.id);

            // Fetch stats
            const { data: statsData } = await supabase
                .from('distributor_dashboard_stats')
                .select('*')
                .eq('distributor_id', user.id)
                .single();

            setStats(statsData);

            // Fetch merchants created by this distributor
            const { data: merchantsData } = await supabase
                .from('merchant_profiles')
                .select('id, full_name, mobile_number, entity_type, onboarding_status, created_at, rejection_reason, distributor_id')
                .eq('distributor_id', user.id)
                .order('created_at', { ascending: false });

            // Fetch pending merchant invitations created by this distributor
            const { data: invitationsData } = await supabase
                .from('merchant_invitations')
                .select('id, merchant_name, merchant_mobile, status, created_at, invitation_token')
                .eq('distributor_id', user.id)
                .eq('status', 'pending')
                .order('created_at', { ascending: false });

            // Combine merchants and invitations into one list (invitations as pending merchants)
            const combinedMerchants = [
                ...(merchantsData || []),
                ...(invitationsData || []).map(inv => ({
                    id: inv.id,
                    full_name: inv.merchant_name,
                    mobile_number: inv.merchant_mobile,
                    entity_type: 'pending_signup',
                    onboarding_status: 'pending' as const,
                    created_at: inv.created_at,
                    invitation_token: inv.invitation_token
                }))
            ];

            setMerchants(combinedMerchants);

            // Fetch transactions (empty for now - table doesn't exist yet)
            setTransactions([]);
        } catch (error) {
            console.error('Error fetching dashboard data:', error);
            toast({
                title: "Error",
                description: "Failed to load dashboard data",
                variant: "destructive"
            });
        } finally {
            setLoading(false);
        }
    };

    const handleCreateMerchant = async () => {
        if (!distributorId) return;
        
        setCreatingMerchant(true);
        try {
            // Get current user (distributor)
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error('Not authenticated');

            // Create invitation record (merchant will create their own profile when they sign up)
            const invitationToken = crypto.randomUUID();
            
            const { data: invitation, error: inviteError } = await supabase
                .from('merchant_invitations')
                .insert({
                    distributor_id: user.id,
                    merchant_name: createMerchantForm.full_name,
                    merchant_mobile: createMerchantForm.mobile_number,
                    invitation_token: invitationToken,
                    status: 'pending'
                })
                .select();

            if (inviteError) throw inviteError;

            const inviteUrl = `${window.location.origin}/invite/${invitationToken}`;

            toast({
                title: "Success!",
                description: `Invitation created for ${createMerchantForm.full_name}! Share this link: ${inviteUrl}`,
            });

            // Reset form
            setCreateMerchantForm({
                full_name: '',
                mobile_number: '',
                email: '',
                business_name: '',
                entity_type: 'sole_proprietor',
                pan_number: '',
                gst_number: ''
            });

            // Refresh merchants list
            fetchDashboardData();
        } catch (error) {
            console.error('Error creating merchant invitation:', error);
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            const details = (error as any)?.message || errorMessage;
            console.log('🔴 Create Merchant Invitation Error:', { error, details });
            toast({
                title: "Error",
                description: `Failed to create invitation: ${details}`,
                variant: "destructive"
            });
        } finally {
            setCreatingMerchant(false);
        }
    };

    const handleSignOut = async () => {
        try {
            await supabase.auth.signOut();
            navigate('/');
        } catch (error) {
            console.error('Sign out error:', error);
            toast({
                title: "Error",
                description: "Failed to sign out",
                variant: "destructive"
            });
        }
    };

    const sendWhatsAppInvite = async () => {
        setSending(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const token = crypto.randomUUID();

            const { error } = await supabase
                .from('merchant_invitations')
                .insert({
                    distributor_id: user.id,
                    merchant_name: inviteData.name,
                    merchant_mobile: inviteData.mobile,
                    invitation_token: token,
                    status: 'sent',
                    sent_via: 'whatsapp'
                });

            if (error) throw error;

            const inviteUrl = `${window.location.origin}/invite/${token}`;
            const message = encodeURIComponent(
                `Hi ${inviteData.name}! You're invited to join our merchant platform. Complete your onboarding here: ${inviteUrl}`
            );
            const whatsappUrl = `https://wa.me/${inviteData.mobile.replace(/[^0-9]/g, '')}?text=${message}`;

            window.open(whatsappUrl, '_blank');

            toast({
                title: "Invitation Sent!",
                description: "WhatsApp invitation has been sent to the merchant"
            });

            setInviteDialogOpen(false);
            setInviteData({ name: '', mobile: '' });
            fetchDashboardData();
        } catch (error) {
            console.error('Error sending invite:', error);
            toast({
                title: "Error",
                description: "Failed to send invitation",
                variant: "destructive"
            });
        } finally {
            setSending(false);
        }
    };

    const getStatusBadge = (status: string) => {
        const variants: Record<string, { color: string; icon: React.ReactNode }> = {
            'pending': { color: 'bg-yellow-100 text-yellow-800', icon: <Clock className="w-3 h-3" /> },
            'created': { color: 'bg-blue-100 text-blue-800', icon: <Clock className="w-3 h-3" /> },
            'submitted': { color: 'bg-blue-100 text-blue-800', icon: <Clock className="w-3 h-3" /> },
            'approved': { color: 'bg-green-100 text-green-800', icon: <CheckCircle className="w-3 h-3" /> },
            'rejected': { color: 'bg-red-100 text-red-800', icon: <XCircle className="w-3 h-3" /> }
        };

        const variant = variants[status] || variants['pending'];

        return (
            <Badge className={`${variant.color} flex items-center gap-1`}>
                {variant.icon}
                {status.replace('_', ' ')}
            </Badge>
        );
    };

    const filteredMerchants = merchants.filter(merchant => {
        const matchesSearch = merchant.full_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
            merchant.mobile_number.includes(searchTerm);
        const matchesFilter = filterStatus === 'all' || merchant.onboarding_status === filterStatus;
        return matchesSearch && matchesFilter;
    });

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-screen">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
            </div>
        );
    }

    const menuItems = [
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'create-merchant', label: 'Create Merchant', icon: Plus },
        { id: 'transactions', label: 'Transactions', icon: CreditCard },
        { 
            id: 'payment-products', 
            label: 'Payment Products', 
            icon: Wallet,
            submenu: [
                { id: 'payout', label: 'Payout', icon: Wallet },
                { id: 'aadhaar', label: 'Aadhaar Validate', icon: Smartphone }
            ]
        },
    ];

    const isSubmenuItem = (id: string): boolean => {
        return menuItems.some(item => item.submenu?.some(sub => sub.id === id));
    };

    const getParentMenu = (id: string): string | null => {
        for (const item of menuItems) {
            if (item.submenu?.some(sub => sub.id === id)) {
                return item.id;
            }
        }
        return null;
    };

    return (
        <div className="min-h-screen bg-background">
            {/* Top Header */}
            <div className="border-b bg-white shadow-sm">
                <div className="flex justify-between items-center px-8 py-4">
                    <div>
                        <h1 className="text-2xl font-bold">Distributor Dashboard</h1>
                        <p className="text-sm text-muted-foreground">Manage your merchant network & payment products</p>
                    </div>
                    <Button variant="outline" onClick={handleSignOut}>
                        <LogOut className="h-4 w-4 mr-2" />
                        Sign Out
                    </Button>
                </div>
            </div>

            {/* Main Layout */}
            <div className="flex">
                {/* Left Sidebar */}
                <div className="w-64 bg-slate-50 border-r min-h-[calc(100vh-120px)]">
                    <nav className="p-4 space-y-2">
                        {menuItems.map((item) => {
                            const Icon = item.icon;
                            const isActive = activeTab === item.id;
                            const hasSubmenu = item.submenu && item.submenu.length > 0;
                            const isParentOfActive = item.submenu?.some(sub => activeTab === sub.id);
                            
                            return (
                                <div key={item.id}>
                                    {/* Main Menu Item */}
                                    <button
                                        onClick={() => setActiveTab(item.id)}
                                        className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors text-left ${
                                            (isActive || isParentOfActive)
                                                ? 'bg-primary text-white'
                                                : 'text-foreground hover:bg-slate-100'
                                        }`}
                                    >
                                        <Icon className="w-5 h-5" />
                                        <span className="font-medium">{item.label}</span>
                                    </button>

                                    {/* Submenu Items */}
                                    {hasSubmenu && isParentOfActive && (
                                        <div className="ml-6 mt-2 space-y-1">
                                            {item.submenu.map((subitem) => {
                                                const SubIcon = subitem.icon;
                                                const isSubActive = activeTab === subitem.id;
                                                return (
                                                    <button
                                                        key={subitem.id}
                                                        onClick={() => setActiveTab(subitem.id)}
                                                        className={`w-full flex items-center gap-2 px-3 py-2 rounded text-sm transition-colors text-left ${
                                                            isSubActive
                                                                ? 'bg-primary/20 text-primary font-medium'
                                                                : 'text-muted-foreground hover:bg-slate-100'
                                                        }`}
                                                    >
                                                        <SubIcon className="w-4 h-4" />
                                                        <span>{subitem.label}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </nav>
                </div>

                {/* Right Content Area */}
                <div className="flex-1 p-8 overflow-auto">
                    {/* DASHBOARD */}
                    {activeTab === 'dashboard' && (
                        <div className="space-y-6">
                            {/* Stats Cards */}
                            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                                <Card>
                                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                                        <CardTitle className="text-sm font-medium">Total Merchants</CardTitle>
                                        <Users className="h-4 w-4 text-muted-foreground" />
                                    </CardHeader>
                                    <CardContent>
                                        <div className="text-2xl font-bold">{stats?.total_merchants || 0}</div>
                                    </CardContent>
                                </Card>

                                <Card>
                                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                                        <CardTitle className="text-sm font-medium">Pending</CardTitle>
                                        <Clock className="h-4 w-4 text-yellow-500" />
                                    </CardHeader>
                                    <CardContent>
                                        <div className="text-2xl font-bold">{stats?.pending_count || 0}</div>
                                    </CardContent>
                                </Card>

                                <Card>
                                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                                        <CardTitle className="text-sm font-medium">Approved</CardTitle>
                                        <CheckCircle className="h-4 w-4 text-green-500" />
                                    </CardHeader>
                                    <CardContent>
                                        <div className="text-2xl font-bold">{stats?.approved_count || 0}</div>
                                    </CardContent>
                                </Card>

                                <Card>
                                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                                        <CardTitle className="text-sm font-medium">Rejected</CardTitle>
                                        <XCircle className="h-4 w-4 text-red-500" />
                                    </CardHeader>
                                    <CardContent>
                                        <div className="text-2xl font-bold">{stats?.rejected_count || 0}</div>
                                    </CardContent>
                                </Card>
                            </div>

                            {/* Merchants List */}
                            <Card>
                                <CardHeader>
                                    <div className="flex justify-between items-center">
                                        <CardTitle>Your Merchants</CardTitle>
                                        <Dialog open={inviteDialogOpen} onOpenChange={setInviteDialogOpen}>
                                            <DialogTrigger asChild>
                                                <Button>
                                                    <Send className="w-4 h-4 mr-2" />
                                                    Invite via WhatsApp
                                                </Button>
                                            </DialogTrigger>
                                            <DialogContent>
                                                <DialogHeader>
                                                    <DialogTitle>Invite New Merchant via WhatsApp</DialogTitle>
                                                </DialogHeader>
                                                <div className="space-y-4 pt-4">
                                                    <div>
                                                        <Label htmlFor="name">Merchant Name</Label>
                                                        <Input
                                                            id="name"
                                                            value={inviteData.name}
                                                            onChange={(e) => setInviteData({ ...inviteData, name: e.target.value })}
                                                            placeholder="Enter merchant name"
                                                        />
                                                    </div>
                                                    <div>
                                                        <Label htmlFor="mobile">Mobile Number</Label>
                                                        <Input
                                                            id="mobile"
                                                            value={inviteData.mobile}
                                                            onChange={(e) => setInviteData({ ...inviteData, mobile: e.target.value })}
                                                            placeholder="+91 98765 43210"
                                                        />
                                                    </div>
                                                    <Button
                                                        onClick={sendWhatsAppInvite}
                                                        disabled={sending || !inviteData.name || !inviteData.mobile}
                                                        className="w-full"
                                                    >
                                                        {sending ? 'Sending...' : 'Send WhatsApp Invite'}
                                                    </Button>
                                                </div>
                                            </DialogContent>
                                        </Dialog>
                                    </div>
                                </CardHeader>
                                <CardContent>
                                    <div className="space-y-4">
                                        <div className="flex gap-4">
                                            <Input
                                                placeholder="Search by name or mobile..."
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
                                                    <SelectItem value="created">Created</SelectItem>
                                                    <SelectItem value="submitted">Submitted</SelectItem>
                                                    <SelectItem value="approved">Approved</SelectItem>
                                                    <SelectItem value="rejected">Rejected</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>

                                        {filteredMerchants.length === 0 ? (
                                            <p className="text-center text-muted-foreground py-8">No merchants found</p>
                                        ) : (
                                            filteredMerchants.map((merchant) => (
                                                <div key={merchant.id} className="flex items-center justify-between p-4 border rounded-lg hover:bg-accent/50 transition-colors">
                                                    <div className="flex-1">
                                                        <h3 className="font-semibold">{merchant.full_name}</h3>
                                                        <p className="text-sm text-muted-foreground">{merchant.mobile_number}</p>
                                                        <p className="text-xs text-muted-foreground mt-1">
                                                            {merchant.entity_type !== 'pending_signup' && merchant.entity_type} {merchant.entity_type !== 'pending_signup' && '•'} {new Date(merchant.created_at).toLocaleDateString()}
                                                        </p>
                                                        {merchant.rejection_reason && (
                                                            <p className="text-xs text-red-600 mt-1">
                                                                Reason: {merchant.rejection_reason}
                                                            </p>
                                                        )}
                                                        {merchant.entity_type === 'pending_signup' && merchant.invitation_token && (
                                                            <div className="mt-2">
                                                                <p className="text-xs text-amber-600 font-medium">Awaiting signup...</p>
                                                                <p className="text-xs text-gray-500 break-all mt-1">
                                                                    Link: {window.location.origin}/invite/{merchant.invitation_token}
                                                                </p>
                                                            </div>
                                                        )}
                                                    </div>
                                                    <div className="flex items-center gap-3">
                                                        {getStatusBadge(merchant.onboarding_status)}
                                                        <Button variant="outline" size="sm">View Details</Button>
                                                    </div>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                        </div>
                    )}

                    {/* CREATE MERCHANT */}
                    {activeTab === 'create-merchant' && (
                        <div>
                            <Card>
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2">
                                        <Plus className="w-5 h-5" />
                                        Create New Merchant
                                    </CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <div className="max-w-2xl space-y-6">
                                        {/* Personal Information */}
                                        <div className="space-y-4">
                                            <h3 className="font-semibold text-lg">Personal Information</h3>
                                            <div className="grid grid-cols-2 gap-4">
                                                <div>
                                                    <Label htmlFor="full_name">Full Name *</Label>
                                                    <Input
                                                        id="full_name"
                                                        value={createMerchantForm.full_name}
                                                        onChange={(e) => setCreateMerchantForm({ ...createMerchantForm, full_name: e.target.value })}
                                                        placeholder="John Doe"
                                                    />
                                                </div>
                                                <div>
                                                    <Label htmlFor="mobile">Mobile Number *</Label>
                                                    <Input
                                                        id="mobile"
                                                        value={createMerchantForm.mobile_number}
                                                        onChange={(e) => setCreateMerchantForm({ ...createMerchantForm, mobile_number: e.target.value })}
                                                        placeholder="+91 98765 43210"
                                                    />
                                                </div>
                                                <div className="col-span-2">
                                                    <Label htmlFor="email">Email *</Label>
                                                    <Input
                                                        id="email"
                                                        type="email"
                                                        value={createMerchantForm.email}
                                                        onChange={(e) => setCreateMerchantForm({ ...createMerchantForm, email: e.target.value })}
                                                        placeholder="john@example.com"
                                                    />
                                                </div>
                                            </div>
                                        </div>

                                        {/* Business Information */}
                                        <div className="space-y-4">
                                            <h3 className="font-semibold text-lg">Business Information</h3>
                                            <div className="grid grid-cols-2 gap-4">
                                                <div>
                                                    <Label htmlFor="business_name">Business Name *</Label>
                                                    <Input
                                                        id="business_name"
                                                        value={createMerchantForm.business_name}
                                                        onChange={(e) => setCreateMerchantForm({ ...createMerchantForm, business_name: e.target.value })}
                                                        placeholder="My Store"
                                                    />
                                                </div>
                                                <div>
                                                    <Label htmlFor="entity_type">Entity Type *</Label>
                                                    <Select value={createMerchantForm.entity_type} onValueChange={(value) => setCreateMerchantForm({ ...createMerchantForm, entity_type: value })}>
                                                        <SelectTrigger>
                                                            <SelectValue />
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            <SelectItem value="sole_proprietor">Sole Proprietor</SelectItem>
                                                            <SelectItem value="partnership">Partnership</SelectItem>
                                                            <SelectItem value="pvt_ltd">Pvt Ltd</SelectItem>
                                                            <SelectItem value="llp">LLP</SelectItem>
                                                        </SelectContent>
                                                    </Select>
                                                </div>
                                                <div>
                                                    <Label htmlFor="pan">PAN Number</Label>
                                                    <Input
                                                        id="pan"
                                                        value={createMerchantForm.pan_number}
                                                        onChange={(e) => setCreateMerchantForm({ ...createMerchantForm, pan_number: e.target.value })}
                                                        placeholder="AAAAA1234A"
                                                    />
                                                </div>
                                                <div>
                                                    <Label htmlFor="gst">GST Number</Label>
                                                    <Input
                                                        id="gst"
                                                        value={createMerchantForm.gst_number}
                                                        onChange={(e) => setCreateMerchantForm({ ...createMerchantForm, gst_number: e.target.value })}
                                                        placeholder="18AABCT1234A1Z0"
                                                    />
                                                </div>
                                            </div>
                                        </div>

                                        <Button
                                            onClick={handleCreateMerchant}
                                            disabled={creatingMerchant || !createMerchantForm.full_name || !createMerchantForm.mobile_number}
                                            className="w-full"
                                            size="lg"
                                        >
                                            {creatingMerchant ? 'Creating...' : 'Create Merchant'}
                                        </Button>
                                    </div>
                                </CardContent>
                            </Card>
                        </div>
                    )}

                    {/* TRANSACTIONS */}
                    {activeTab === 'transactions' && (
                        <div>
                            <Card>
                                <CardHeader>
                                    <CardTitle>Merchant Transactions</CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <div className="space-y-4">
                                        {transactions.length === 0 ? (
                                            <p className="text-center text-muted-foreground py-8">No transactions found</p>
                                        ) : (
                                            <div className="overflow-x-auto">
                                                <table className="w-full text-sm">
                                                    <thead>
                                                        <tr className="border-b">
                                                            <th className="text-left py-3 px-4 font-semibold">Merchant</th>
                                                            <th className="text-left py-3 px-4 font-semibold">Amount</th>
                                                            <th className="text-left py-3 px-4 font-semibold">Payment Method</th>
                                                            <th className="text-left py-3 px-4 font-semibold">Status</th>
                                                            <th className="text-left py-3 px-4 font-semibold">Date</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {transactions.map((txn) => (
                                                            <tr key={txn.id} className="border-b hover:bg-accent/50">
                                                                <td className="py-3 px-4">{txn.merchant_name}</td>
                                                                <td className="py-3 px-4 font-semibold">₹{txn.amount.toFixed(2)}</td>
                                                                <td className="py-3 px-4">{txn.payment_method}</td>
                                                                <td className="py-3 px-4">{getStatusBadge(txn.status)}</td>
                                                                <td className="py-3 px-4">{new Date(txn.transaction_date).toLocaleDateString()}</td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                        </div>
                    )}

                    {/* PAYMENT PRODUCTS */}
                    {activeTab === 'payment-products' && (
                        <div className="space-y-6">
                            <Card>
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2">
                                        <Wallet className="w-5 h-5" />
                                        Payment Products
                                    </CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div 
                                            onClick={() => setActiveTab('payout')}
                                            className="p-6 border rounded-lg hover:bg-accent/50 cursor-pointer transition-colors"
                                        >
                                            <div className="flex items-center gap-3 mb-2">
                                                <Wallet className="w-6 h-6 text-primary" />
                                                <h3 className="font-semibold text-lg">Payout</h3>
                                            </div>
                                            <p className="text-sm text-muted-foreground">Configure settlement and payment policies for your merchants</p>
                                            <Button variant="link" className="mt-3">Configure →</Button>
                                        </div>

                                        <div 
                                            onClick={() => setActiveTab('aadhaar')}
                                            className="p-6 border rounded-lg hover:bg-accent/50 cursor-pointer transition-colors"
                                        >
                                            <div className="flex items-center gap-3 mb-2">
                                                <Smartphone className="w-6 h-6 text-primary" />
                                                <h3 className="font-semibold text-lg">Aadhaar Validate</h3>
                                            </div>
                                            <p className="text-sm text-muted-foreground">Enable Aadhaar verification for customer KYC</p>
                                            <Button variant="link" className="mt-3">Configure →</Button>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        </div>
                    )}

                    {/* PAYOUT - Subsection of Payment Products */}
                    {activeTab === 'payout' && (
                        <div>
                            <div className="mb-6">
                                <Button 
                                    variant="ghost" 
                                    onClick={() => setActiveTab('payment-products')}
                                    className="mb-4"
                                >
                                    ← Back to Payment Products
                                </Button>
                            </div>
                            <Card>
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2">
                                        <Wallet className="w-5 h-5" />
                                        Payout Configuration
                                    </CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <div className="max-w-2xl space-y-4">
                                        <div className="flex items-center justify-between p-4 border rounded-lg bg-accent/50">
                                            <div>
                                                <h4 className="font-semibold">Enable Payout</h4>
                                                <p className="text-sm text-muted-foreground">Allow merchants to request payouts</p>
                                            </div>
                                            <input
                                                type="checkbox"
                                                checked={payoutForm.active}
                                                onChange={(e) => setPayoutForm({ ...payoutForm, active: e.target.checked })}
                                                className="w-6 h-6 cursor-pointer"
                                            />
                                        </div>

                                        {payoutForm.active && (
                                            <>
                                                <div className="grid grid-cols-2 gap-4">
                                                    <div>
                                                        <Label htmlFor="settlement_frequency">Settlement Frequency</Label>
                                                        <Select value={payoutForm.settlement_frequency} onValueChange={(value) => setPayoutForm({ ...payoutForm, settlement_frequency: value })}>
                                                            <SelectTrigger>
                                                                <SelectValue />
                                                            </SelectTrigger>
                                                            <SelectContent>
                                                                <SelectItem value="daily">Daily</SelectItem>
                                                                <SelectItem value="weekly">Weekly</SelectItem>
                                                                <SelectItem value="bi_weekly">Bi-weekly</SelectItem>
                                                                <SelectItem value="monthly">Monthly</SelectItem>
                                                            </SelectContent>
                                                        </Select>
                                                    </div>
                                                    <div>
                                                        <Label htmlFor="min_payout">Minimum Payout Amount (₹)</Label>
                                                        <Input
                                                            id="min_payout"
                                                            type="number"
                                                            value={payoutForm.minimum_payout}
                                                            onChange={(e) => setPayoutForm({ ...payoutForm, minimum_payout: e.target.value })}
                                                            placeholder="1000"
                                                        />
                                                    </div>
                                                </div>
                                                <div>
                                                    <Label htmlFor="payout_notes">Additional Notes</Label>
                                                    <Textarea
                                                        id="payout_notes"
                                                        value={payoutForm.notes}
                                                        onChange={(e) => setPayoutForm({ ...payoutForm, notes: e.target.value })}
                                                        placeholder="Any additional notes about payout policy..."
                                                    />
                                                </div>
                                                <Button className="w-full">Save Payout Configuration</Button>
                                            </>
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                        </div>
                    )}

                    {/* AADHAAR - Subsection of Payment Products */}
                    {activeTab === 'aadhaar' && (
                        <div>
                            <div className="mb-6">
                                <Button 
                                    variant="ghost" 
                                    onClick={() => setActiveTab('payment-products')}
                                    className="mb-4"
                                >
                                    ← Back to Payment Products
                                </Button>
                            </div>
                            <Card>
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2">
                                        <Smartphone className="w-5 h-5" />
                                        Aadhaar Validation Configuration
                                    </CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <div className="max-w-2xl space-y-4">
                                        <div className="flex items-center justify-between p-4 border rounded-lg bg-accent/50">
                                            <div>
                                                <h4 className="font-semibold">Enable Aadhaar Validation</h4>
                                                <p className="text-sm text-muted-foreground">Allow merchants to validate customer Aadhaar</p>
                                            </div>
                                            <input
                                                type="checkbox"
                                                checked={aadhaarForm.active}
                                                onChange={(e) => setAadhaarForm({ ...aadhaarForm, active: e.target.checked })}
                                                className="w-6 h-6 cursor-pointer"
                                            />
                                        </div>

                                        {aadhaarForm.active && (
                                            <>
                                                <div>
                                                    <Label htmlFor="verification_level">Verification Level</Label>
                                                    <Select value={aadhaarForm.verification_level} onValueChange={(value) => setAadhaarForm({ ...aadhaarForm, verification_level: value })}>
                                                        <SelectTrigger>
                                                            <SelectValue />
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            <SelectItem value="ekyc">e-KYC (Instant)</SelectItem>
                                                            <SelectItem value="otp">OTP Verification</SelectItem>
                                                            <SelectItem value="paperless">Paperless KYC</SelectItem>
                                                        </SelectContent>
                                                    </Select>
                                                </div>
                                                <div>
                                                    <Label htmlFor="aadhaar_notes">Additional Notes</Label>
                                                    <Textarea
                                                        id="aadhaar_notes"
                                                        value={aadhaarForm.notes}
                                                        onChange={(e) => setAadhaarForm({ ...aadhaarForm, notes: e.target.value })}
                                                        placeholder="Any additional notes about Aadhaar validation..."
                                                    />
                                                </div>
                                                <Button className="w-full">Save Aadhaar Configuration</Button>
                                            </>
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
