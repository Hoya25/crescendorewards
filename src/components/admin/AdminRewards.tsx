import { useEffect, useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/hooks/use-toast';
import { SponsorshipEditor } from '@/components/admin/SponsorshipEditor';
import { TierPricingEditor } from '@/components/admin/TierPricingEditor';
import { getSponsorshipStatus, formatSponsorshipStatus, type SponsorshipData } from '@/lib/sponsorship-utils';
import { PermissionGate } from '@/components/admin/PermissionGate';
import { useAdminRole } from '@/hooks/useAdminRole';
import { 
  Plus, Pencil, Trash2, Upload, X, Image as ImageIcon, Lock, 
  MoreHorizontal, Copy, ExternalLink, Gift, ChevronUp, ChevronDown,
  Minus, Search, Star, AlertTriangle, Heart, ShoppingCart, Package, Megaphone, Truck,
  Shield, GripVertical, Save, RotateCcw, Loader2, ArrowUp, ArrowDown, Undo2, Sparkles,
  Filter, Clock, Eye, DollarSign, Calendar
} from 'lucide-react';
import { BulkTierPricingModal } from './BulkTierPricingModal';
import { RewardPreviewDialog } from './RewardPreviewDialog';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { EditableCell } from './EditableCell';
import { cn } from '@/lib/utils';
import type { DeliveryMethod, RequiredDataField } from '@/types/delivery';
import { RewardImageGallery, type GalleryImage, saveGalleryImages, loadGalleryImages } from '@/components/RewardImageGallery';
import { RewardImageUpload } from '@/components/admin/RewardImageUpload';
import { DELIVERY_METHOD_LABELS, DELIVERY_METHOD_REQUIRED_FIELDS } from '@/types/delivery';
import { validateTierPricing, type ValidationResult } from '@/utils/tierPricingValidation';

interface Reward {
  id: string;
  title: string;
  description: string;
  category: string;
  cost: number;
  stock_quantity: number | null;
  is_active: boolean;
  image_url: string | null;
  is_featured: boolean;
  token_gated: boolean;
  token_contract_address: string | null;
  minimum_token_balance: number;
  token_name: string | null;
  token_symbol: string | null;
  created_at: string;
  claim_count?: number;
  wishlist_count?: number;
  brand_id?: string | null;
  display_order: number;
  // Sponsorship fields
  sponsor_enabled: boolean;
  sponsor_name: string | null;
  sponsor_logo: string | null;
  sponsor_link: string | null;
  sponsor_start_date: string | null;
  sponsor_end_date: string | null;
  // Showcase
  show_in_showcase: boolean;
  showcase_order: number;
  // Delivery fields
  delivery_method: DeliveryMethod | null;
  required_user_data: RequiredDataField[] | null;
  delivery_instructions: string | null;
  // Status tier restriction
  min_status_tier: string | null;
  status_tier_claims_cost: Record<string, number> | null;
  // Scheduling
  publish_at: string | null;
  unpublish_at: string | null;
}

interface Brand {
  id: string;
  name: string;
}

interface RewardPageFields {
  credit_kind: 'everyday' | 'official' | 'direct' | null;
  credit_line: string | null;
  story: string | null;
  early_access_statuses: string[];
  opens_to_all_at: string | null;
  is_rehearsal: boolean;
  /** Typed list of account ids; checked and split when saving. */
  rehearsal_ids_text: string;
}

const EMPTY_PAGE_FIELDS: RewardPageFields = {
  credit_kind: null,
  credit_line: null,
  story: null,
  early_access_statuses: [],
  opens_to_all_at: null,
  is_rehearsal: false,
  rehearsal_ids_text: '',
};

const EARLY_ACCESS_STATUSES = ['bronze', 'silver', 'gold', 'platinum', 'diamond'];
const ACCOUNT_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const pageFieldsFrom = (r: any): RewardPageFields => ({
  credit_kind: r?.credit_kind ?? null,
  credit_line: r?.credit_line ?? null,
  story: r?.story ?? null,
  early_access_statuses: Array.isArray(r?.early_access_statuses) ? r.early_access_statuses : [],
  opens_to_all_at: r?.opens_to_all_at ?? null,
  is_rehearsal: r?.is_rehearsal === true,
  rehearsal_ids_text: Array.isArray(r?.rehearsal_user_ids) ? r.rehearsal_user_ids.join('\n') : '',
});

type SortField = 'display_order' | 'title' | 'cost' | 'stock_quantity' | 'claim_count' | 'wishlist_count' | 'created_at';
type SortDirection = 'asc' | 'desc';

// Status tier options for reward eligibility
const STATUS_TIER_OPTIONS = [
  { value: 'none', label: 'All Members', description: 'Anyone can claim' },
  { value: 'bronze', label: 'Bronze & Above', description: 'Bronze, Silver, Gold, Platinum, Diamond' },
  { value: 'silver', label: 'Silver & Above', description: 'Silver, Gold, Platinum, Diamond' },
  { value: 'gold', label: 'Gold & Above', description: 'Gold, Platinum, Diamond' },
  { value: 'platinum', label: 'Platinum & Above', description: 'Platinum, Diamond' },
  { value: 'diamond', label: 'Diamond Only', description: 'Diamond tier exclusive' },
];

const CATEGORIES = [
  { value: 'all', label: 'All Categories' },
  { value: 'experiences', label: 'Experiences' },
  { value: 'merch', label: 'Merch' },
  { value: 'subscriptions', label: 'Subscriptions' },
  { value: 'community', label: 'Community' },
];

// Quick filter tabs
const QUICK_FILTER_TABS = [
  { value: 'all', label: 'All Rewards', icon: Package },
  { value: 'active', label: 'Active', icon: null },
  { value: 'sponsored', label: 'Sponsored', icon: Sparkles },
  { value: 'featured', label: 'Featured', icon: Star },
  { value: 'showcase', label: 'BH Showcase', icon: Eye },
  { value: 'inactive', label: 'Inactive', icon: null },
];

const STATUS_FILTERS = [
  { value: 'all', label: 'All Status' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'featured', label: 'Featured' },
  { value: 'sponsored', label: 'Sponsored' },
  { value: 'low_stock', label: 'Low Stock (<5)' },
  { value: 'out_of_stock', label: 'Out of Stock' },
];

const STATUS_ACCESS_FILTERS = [
  { value: 'all', label: 'All Access' },
  { value: 'unrestricted', label: '🔓 Unrestricted' },
  { value: 'bronze', label: '🥉 Bronze+' },
  { value: 'silver', label: '🥈 Silver+' },
  { value: 'gold', label: '🥇 Gold+' },
  { value: 'platinum', label: '💎 Platinum+' },
  { value: 'diamond', label: '👑 Diamond Only' },
  { value: 'tiered-pricing', label: '💲 Has Tier Pricing' },
];

interface TierPricing {
  bronze: number;
  silver: number;
  gold: number;
  platinum: number;
  diamond: number;
}

const TIER_BADGES: Record<string, { emoji: string; label: string; className: string }> = {
  all: { emoji: '🔓', label: 'All', className: 'bg-green-500/10 text-green-600 border-green-200' },
  bronze: { emoji: '🥉', label: 'Bronze+', className: 'bg-orange-500/10 text-orange-600 border-orange-200' },
  silver: { emoji: '🥈', label: 'Silver+', className: 'bg-slate-400/10 text-slate-600 border-slate-300' },
  gold: { emoji: '🥇', label: 'Gold+', className: 'bg-amber-500/10 text-amber-600 border-amber-200' },
  platinum: { emoji: '💎', label: 'Platinum+', className: 'bg-slate-500/10 text-slate-700 border-slate-300' },
  diamond: { emoji: '👑', label: 'Diamond', className: 'bg-cyan-500/10 text-cyan-600 border-cyan-200' },
};

export function AdminRewards() {
  const { hasPermission, logActivity } = useAdminRole();
  const [searchParams, setSearchParams] = useSearchParams();
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingReward, setEditingReward] = useState<Reward | null>(null);
  const [uploading, setUploading] = useState(false);
  const [galleryImages, setGalleryImages] = useState<GalleryImage[]>([]);
  
  // Filters
  const [quickFilterTab, setQuickFilterTab] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [statusAccessFilter, setStatusAccessFilter] = useState('all');
  
  // Tier pricing state
  const [tierPricingEnabled, setTierPricingEnabled] = useState(false);
  const [tierPricing, setTierPricing] = useState<TierPricing | null>(null);
  const [tierPricingValidation, setTierPricingValidation] = useState<ValidationResult | null>(null);
  
  // Sorting & Ordering
  const [sortField, setSortField] = useState<SortField>('display_order');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [orderMode, setOrderMode] = useState(false);
  const [originalRewards, setOriginalRewards] = useState<Reward[]>([]);
  const [savingOrder, setSavingOrder] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  
  // Selection
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  
  // Gift modal
  const [showGiftModal, setShowGiftModal] = useState(false);
  const [giftReward, setGiftReward] = useState<Reward | null>(null);
  const [giftUserSearch, setGiftUserSearch] = useState('');
  const [giftUsers, setGiftUsers] = useState<any[]>([]);
  const [selectedGiftUser, setSelectedGiftUser] = useState<any>(null);
  const [giftingInProgress, setGiftingInProgress] = useState(false);
  
  // Bulk sponsorship modal
  const [showBulkSponsorModal, setShowBulkSponsorModal] = useState(false);
  const [bulkSponsorData, setBulkSponsorData] = useState({
    sponsor_name: '',
    sponsor_logo: '',
    sponsor_link: '',
    sponsor_start_date: '',
    sponsor_end_date: '',
  });
  const [bulkSponsorSaving, setBulkSponsorSaving] = useState(false);
  
  // Bulk tier pricing modal
  const [showBulkTierPricingModal, setShowBulkTierPricingModal] = useState(false);
  
  // Preview modal
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  
  // Delete confirmation
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteReward, setDeleteReward] = useState<Reward | null>(null);
  const [deleteClaimCount, setDeleteClaimCount] = useState(0);

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    category: 'alliance_tokens',
    cost: 0,
    stock_quantity: null as number | null,
    is_active: true,
    image_url: null as string | null,
    is_featured: false,
    show_in_showcase: false,
    token_gated: false,
    token_contract_address: null as string | null,
    minimum_token_balance: 1,
    token_name: null as string | null,
    token_symbol: null as string | null,
    brand_id: null as string | null,
    // Sponsorship fields
    sponsor_enabled: false,
    sponsor_name: null as string | null,
    sponsor_logo: null as string | null,
    sponsor_link: null as string | null,
    sponsor_start_date: null as string | null,
    sponsor_end_date: null as string | null,
    // Delivery fields
    delivery_method: 'email' as DeliveryMethod,
    required_user_data: ['email'] as RequiredDataField[],
    delivery_instructions: null as string | null,
    // Status tier restriction
    min_status_tier: null as string | null,
    // Monthly Drop scheduling
    publish_at: null as string | null,
    unpublish_at: null as string | null,
    // Powered By
    show_powered_by: false,
    powered_by_name: null as string | null,
  });

  const [brands, setBrands] = useState<Brand[]>([]);

  // Reward page fields (credit, story, early window, rehearsal)
  const [pageFields, setPageFields] = useState<RewardPageFields>(EMPTY_PAGE_FIELDS);

  useEffect(() => {
    loadRewards();
    loadBrands();
  }, []);

  // Handle edit query param for quick edit from reward detail page
  useEffect(() => {
    const editId = searchParams.get('edit');
    if (editId && rewards.length > 0 && !loading) {
      const rewardToEdit = rewards.find(r => r.id === editId);
      if (rewardToEdit) {
        // Inline the edit logic to avoid calling handleOpenModal before it's defined
        setEditingReward(rewardToEdit);
          setFormData({
          title: rewardToEdit.title,
          description: rewardToEdit.description,
          category: rewardToEdit.category,
          cost: rewardToEdit.cost,
          stock_quantity: rewardToEdit.stock_quantity,
          is_active: rewardToEdit.is_active,
          image_url: rewardToEdit.image_url,
          is_featured: rewardToEdit.is_featured,
          show_in_showcase: rewardToEdit.show_in_showcase || false,
          token_gated: rewardToEdit.token_gated || false,
          token_contract_address: rewardToEdit.token_contract_address,
          minimum_token_balance: rewardToEdit.minimum_token_balance || 1,
          token_name: rewardToEdit.token_name,
          token_symbol: rewardToEdit.token_symbol,
          brand_id: rewardToEdit.brand_id || null,
          sponsor_enabled: rewardToEdit.sponsor_enabled || false,
          sponsor_name: rewardToEdit.sponsor_name,
          sponsor_logo: rewardToEdit.sponsor_logo,
          sponsor_link: rewardToEdit.sponsor_link,
          sponsor_start_date: rewardToEdit.sponsor_start_date,
          sponsor_end_date: rewardToEdit.sponsor_end_date,
          delivery_method: (rewardToEdit.delivery_method as DeliveryMethod) || 'email',
          required_user_data: rewardToEdit.required_user_data || ['email'],
          delivery_instructions: rewardToEdit.delivery_instructions,
          min_status_tier: rewardToEdit.min_status_tier || null,
           publish_at: rewardToEdit.publish_at || null,
           unpublish_at: rewardToEdit.unpublish_at || null,
           show_powered_by: (rewardToEdit as any).show_powered_by || false,
           powered_by_name: (rewardToEdit as any).powered_by_name || null,
        });
        setPageFields(pageFieldsFrom(rewardToEdit));
        // Load gallery images async
        loadGalleryImages(rewardToEdit.id, rewardToEdit.image_url).then(setGalleryImages);
        setShowModal(true);
        // Clear the edit param from URL
        searchParams.delete('edit');
        setSearchParams(searchParams, { replace: true });
      }
    }
  }, [rewards, searchParams, loading]);

  const loadBrands = async () => {
    const { data } = await supabase
      .from('brands')
      .select('id, name')
      .order('name');
    setBrands(data || []);
  };

  const loadRewards = async () => {
    try {
      setLoading(true);
      
      // Fetch rewards with display_order
      const { data: rewardsData, error: rewardsError } = await supabase
        .from('rewards')
        .select('*')
        .order('display_order', { ascending: true, nullsFirst: false });

      if (rewardsError) throw rewardsError;

      // Fetch claim counts
      const { data: claimsData } = await supabase
        .from('rewards_claims')
        .select('reward_id');

      // Fetch wishlist counts
      const { data: wishlistData } = await supabase
        .from('reward_wishlists')
        .select('reward_id');

      // Calculate counts
      const claimCounts = (claimsData || []).reduce((acc, claim) => {
        acc[claim.reward_id] = (acc[claim.reward_id] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);

      const wishlistCounts = (wishlistData || []).reduce((acc, wishlist) => {
        acc[wishlist.reward_id] = (acc[wishlist.reward_id] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);

      // Merge data with display_order fallback
      const enrichedRewards = (rewardsData || []).map((reward, idx) => ({
        ...reward,
        display_order: reward.display_order ?? idx + 1,
        status_tier_claims_cost: reward.status_tier_claims_cost as Record<string, number> | null,
        delivery_method: (reward.delivery_method || 'email') as DeliveryMethod,
        required_user_data: reward.required_user_data as RequiredDataField[] | null,
        claim_count: claimCounts[reward.id] || 0,
        wishlist_count: wishlistCounts[reward.id] || 0,
      }));

      setRewards(enrichedRewards as Reward[]);
      setOriginalRewards(JSON.parse(JSON.stringify(enrichedRewards)));
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to load rewards',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  // Helper to check if reward has tier pricing
  const hasTierPricing = (reward: Reward): boolean => {
    if (!reward.status_tier_claims_cost) return false;
    const costs = reward.status_tier_claims_cost;
    const values = Object.values(costs).filter(v => typeof v === 'number');
    if (values.length === 0) return false;
    return values.some(v => v !== reward.cost && v !== null);
  };

  // Check for unsaved order changes
  const hasOrderChanges = useMemo(() => {
    return rewards.some(reward => {
      const original = originalRewards.find(r => r.id === reward.id);
      return !original || reward.display_order !== original.display_order;
    });
  }, [rewards, originalRewards]);

  // Drag handlers for row ordering
  const handleRowDragStart = (e: React.DragEvent, id: string) => {
    if (!orderMode) return;
    setDraggedId(id);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
  };

  const handleRowDragOver = (e: React.DragEvent, id: string) => {
    e.preventDefault();
    if (orderMode && draggedId && draggedId !== id) {
      setDragOverId(id);
    }
  };

  const handleRowDragLeave = () => {
    setDragOverId(null);
  };

  const handleRowDrop = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    setDragOverId(null);

    if (!orderMode || !draggedId || draggedId === targetId) {
      setDraggedId(null);
      return;
    }

    setRewards(prev => {
      const sorted = [...prev].sort((a, b) => a.display_order - b.display_order);
      const draggedIdx = sorted.findIndex(r => r.id === draggedId);
      const targetIdx = sorted.findIndex(r => r.id === targetId);

      if (draggedIdx === -1 || targetIdx === -1) return prev;

      const [dragged] = sorted.splice(draggedIdx, 1);
      sorted.splice(targetIdx, 0, dragged);

      return sorted.map((r, i) => ({ ...r, display_order: i + 1 }));
    });

    // Ensure the table keeps showing the marketplace order when leaving Reorder Mode
    setSortField('display_order');
    setSortDirection('asc');

    setDraggedId(null);
  };

  const handleRowDragEnd = () => {
    setDraggedId(null);
    setDragOverId(null);
  };

  // Move selected to top/bottom
  const moveSelectedToPosition = (position: 'top' | 'bottom') => {
    if (selectedIds.size === 0) return;

    setRewards(prev => {
      const sorted = [...prev].sort((a, b) => a.display_order - b.display_order);
      const selected = sorted.filter(r => selectedIds.has(r.id));
      const unselected = sorted.filter(r => !selectedIds.has(r.id));

      const reordered = position === 'top' 
        ? [...selected, ...unselected] 
        : [...unselected, ...selected];

      return reordered.map((r, i) => ({ ...r, display_order: i + 1 }));
    });

    // Keep view aligned to marketplace order after reordering
    setSortField('display_order');
    setSortDirection('asc');
    setSelectedIds(new Set());
  };

  // Save order changes
  const saveOrderChanges = async () => {
    setSavingOrder(true);
    try {
      const updates = rewards.filter(r => {
        const original = originalRewards.find(o => o.id === r.id);
        return !original || r.display_order !== original.display_order;
      });

      for (const reward of updates) {
        const { error } = await supabase
          .from('rewards')
          .update({ display_order: reward.display_order })
          .eq('id', reward.id);

        if (error) throw error;
      }

      setOriginalRewards(JSON.parse(JSON.stringify(rewards)));
      toast({ title: 'Order Saved', description: `Updated ${updates.length} reward positions` });
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to save order',
        variant: 'destructive',
      });
    } finally {
      setSavingOrder(false);
    }
  };

  // Discard order changes
  const discardOrderChanges = () => {
    setRewards(JSON.parse(JSON.stringify(originalRewards)));
    setSelectedIds(new Set());
  };

  // Filtered and sorted rewards
  const filteredRewards = useMemo(() => {
    let filtered = rewards.filter(reward => {
      // Search filter
      if (searchTerm && !reward.title.toLowerCase().includes(searchTerm.toLowerCase())) {
        return false;
      }
      
      // Category filter
      if (categoryFilter !== 'all' && reward.category !== categoryFilter) {
        return false;
      }
      
      // Quick filter tab
      switch (quickFilterTab) {
        case 'active':
          if (!reward.is_active) return false;
          break;
        case 'inactive':
          if (reward.is_active) return false;
          break;
        case 'sponsored':
          if (!reward.sponsor_enabled) return false;
          break;
        case 'featured':
          if (!reward.is_featured) return false;
          break;
        case 'showcase':
          if (!reward.show_in_showcase) return false;
          break;
      }
      
      // Status access filter
      if (statusAccessFilter !== 'all') {
        if (statusAccessFilter === 'unrestricted' && reward.min_status_tier) return false;
        if (statusAccessFilter === 'tiered-pricing' && !hasTierPricing(reward)) return false;
        if (['bronze', 'silver', 'gold', 'platinum', 'diamond'].includes(statusAccessFilter) && 
            reward.min_status_tier !== statusAccessFilter) return false;
      }
      
      // Status filter (additional fine-grained filter)
      switch (statusFilter) {
        case 'active':
          if (!reward.is_active) return false;
          break;
        case 'inactive':
          if (reward.is_active) return false;
          break;
        case 'featured':
          if (!reward.is_featured) return false;
          break;
        case 'sponsored':
          if (!reward.sponsor_enabled) return false;
          break;
        case 'low_stock':
          if (reward.stock_quantity === null || reward.stock_quantity >= 5) return false;
          break;
        case 'out_of_stock':
          if (reward.stock_quantity === null || reward.stock_quantity > 0) return false;
          break;
      }
      
      return true;
    });

    // Sort by display_order when in order mode, otherwise by selected sort
    if (orderMode) {
      filtered.sort((a, b) => a.display_order - b.display_order);
    } else {
      filtered.sort((a, b) => {
        let aVal: any = a[sortField];
        let bVal: any = b[sortField];
        if (aVal === null) aVal = sortField === 'stock_quantity' ? Infinity : '';
        if (bVal === null) bVal = sortField === 'stock_quantity' ? Infinity : '';
        if (typeof aVal === 'string') {
          return sortDirection === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
        }
        return sortDirection === 'asc' ? aVal - bVal : bVal - aVal;
      });
    }

    return filtered;
  }, [rewards, searchTerm, categoryFilter, statusFilter, statusAccessFilter, quickFilterTab, sortField, sortDirection, orderMode]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return null;
    return sortDirection === 'asc' ? 
      <ChevronUp className="w-4 h-4 inline ml-1" /> : 
      <ChevronDown className="w-4 h-4 inline ml-1" />;
  };

  const handleOpenModal = (reward?: Reward) => {
    if (reward) {
      setEditingReward(reward);
      setFormData({
        title: reward.title,
        description: reward.description,
        category: reward.category,
        cost: reward.cost,
        stock_quantity: reward.stock_quantity,
        is_active: reward.is_active,
        image_url: reward.image_url,
        is_featured: reward.is_featured,
        show_in_showcase: reward.show_in_showcase || false,
        token_gated: reward.token_gated || false,
        token_contract_address: reward.token_contract_address,
        minimum_token_balance: reward.minimum_token_balance || 1,
        token_name: reward.token_name,
        token_symbol: reward.token_symbol,
        brand_id: reward.brand_id || null,
        sponsor_enabled: reward.sponsor_enabled || false,
        sponsor_name: reward.sponsor_name,
        sponsor_logo: reward.sponsor_logo,
        sponsor_link: reward.sponsor_link,
        sponsor_start_date: reward.sponsor_start_date,
        sponsor_end_date: reward.sponsor_end_date,
        delivery_method: (reward.delivery_method as DeliveryMethod) || 'email',
        required_user_data: reward.required_user_data || ['email'],
        delivery_instructions: reward.delivery_instructions,
        min_status_tier: reward.min_status_tier || null,
        publish_at: reward.publish_at || null,
        unpublish_at: reward.unpublish_at || null,
        show_powered_by: (reward as any).show_powered_by || false,
        powered_by_name: (reward as any).powered_by_name || null,
      });
      setPageFields(pageFieldsFrom(reward));
      // Set tier pricing state from existing reward
      const hasPricing = reward.status_tier_claims_cost && 
        Object.keys(reward.status_tier_claims_cost).length > 0;
      setTierPricingEnabled(hasPricing);
      if (hasPricing && reward.status_tier_claims_cost) {
        setTierPricing({
          bronze: reward.status_tier_claims_cost.bronze ?? reward.cost,
          silver: reward.status_tier_claims_cost.silver ?? reward.cost,
          gold: reward.status_tier_claims_cost.gold ?? reward.cost,
          platinum: reward.status_tier_claims_cost.platinum ?? reward.cost,
          diamond: reward.status_tier_claims_cost.diamond ?? reward.cost,
        });
      } else {
        setTierPricing(null);
      }
      loadGalleryImages(reward.id, reward.image_url).then(setGalleryImages);
    } else {
      setEditingReward(null);
      setFormData({
        title: '',
        description: '',
        category: 'alliance_tokens',
        cost: 0,
        stock_quantity: null,
        is_active: true,
        image_url: null,
        is_featured: false,
        show_in_showcase: false,
        token_gated: false,
        token_contract_address: null,
        minimum_token_balance: 1,
        token_name: null,
        token_symbol: null,
        brand_id: null,
        sponsor_enabled: false,
        sponsor_name: null,
        sponsor_logo: null,
        sponsor_link: null,
        sponsor_start_date: null,
        sponsor_end_date: null,
        delivery_method: 'email',
        required_user_data: ['email'],
        delivery_instructions: null,
        min_status_tier: null,
        publish_at: null,
        unpublish_at: null,
        show_powered_by: false,
        powered_by_name: null,
      });
      setPageFields(EMPTY_PAGE_FIELDS);
      setTierPricingEnabled(false);
      setTierPricing(null);
      setGalleryImages([]);
    }
    setShowModal(true);
  };

  const handleDuplicate = (reward: Reward) => {
    setEditingReward(null);
    setFormData({
      title: `${reward.title} (Copy)`,
      description: reward.description,
      category: reward.category,
      cost: reward.cost,
      stock_quantity: reward.stock_quantity,
      is_active: false, // Start as inactive
      image_url: reward.image_url,
      is_featured: false,
      show_in_showcase: false,
      token_gated: reward.token_gated || false,
      token_contract_address: reward.token_contract_address,
      minimum_token_balance: reward.minimum_token_balance || 1,
      token_name: reward.token_name,
      token_symbol: reward.token_symbol,
      brand_id: reward.brand_id || null,
      sponsor_enabled: false, // Don't duplicate sponsorship
      sponsor_name: null,
      sponsor_logo: null,
      sponsor_link: null,
      sponsor_start_date: null,
      sponsor_end_date: null,
      delivery_method: (reward.delivery_method as DeliveryMethod) || 'email',
      required_user_data: reward.required_user_data || ['email'],
      delivery_instructions: reward.delivery_instructions,
      min_status_tier: reward.min_status_tier || null,
      publish_at: null,
      unpublish_at: null,
      show_powered_by: false,
      powered_by_name: null,
    });
    // A copy is never a rehearsal reward until an admin says so.
    setPageFields({ ...pageFieldsFrom(reward), is_rehearsal: false, rehearsal_ids_text: '' });
    loadGalleryImages(reward.id, reward.image_url).then(setGalleryImages);
    setShowModal(true);
  };

  // Quick toggle handlers
  const toggleActive = async (id: string, currentStatus: boolean) => {
    try {
      const { error } = await supabase
        .from('rewards')
        .update({ is_active: !currentStatus })
        .eq('id', id);

      if (error) throw error;
      
      setRewards(prev => prev.map(r => r.id === id ? { ...r, is_active: !currentStatus } : r));
      toast({ 
        title: !currentStatus ? 'Activated' : 'Deactivated',
        description: `Reward ${!currentStatus ? 'is now visible' : 'hidden from'} marketplace`,
      });
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to update reward status',
        variant: 'destructive',
      });
    }
  };

  const toggleFeatured = async (id: string, currentStatus: boolean) => {
    try {
      const { error } = await supabase
        .from('rewards')
        .update({ is_featured: !currentStatus })
        .eq('id', id);

      if (error) throw error;
      
      setRewards(prev => prev.map(r => r.id === id ? { ...r, is_featured: !currentStatus } : r));
      toast({ 
        title: !currentStatus ? 'Featured' : 'Unfeatured',
        description: `Reward ${!currentStatus ? 'added to' : 'removed from'} featured carousel`,
      });
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to update featured status',
        variant: 'destructive',
      });
    }
  };

  const toggleSponsorship = async (id: string, currentStatus: boolean) => {
    try {
      const { error } = await supabase
        .from('rewards')
        .update({ sponsor_enabled: !currentStatus })
        .eq('id', id);

      if (error) throw error;
      
      setRewards(prev => prev.map(r => r.id === id ? { ...r, sponsor_enabled: !currentStatus } : r));
      toast({ 
        title: !currentStatus ? 'Sponsorship Enabled' : 'Sponsorship Disabled',
        description: `Sponsorship ${!currentStatus ? 'is now visible' : 'hidden from'} users`,
      });
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to update sponsorship status',
        variant: 'destructive',
      });
    }
  };

  // Stock adjustment
  const adjustStock = async (id: string, delta: number) => {
    const reward = rewards.find(r => r.id === id);
    if (!reward || reward.stock_quantity === null) return;
    
    const newStock = Math.max(0, reward.stock_quantity + delta);
    
    try {
      const { error } = await supabase
        .from('rewards')
        .update({ stock_quantity: newStock })
        .eq('id', id);

      if (error) throw error;
      
      setRewards(prev => prev.map(r => r.id === id ? { ...r, stock_quantity: newStock } : r));
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to update stock',
        variant: 'destructive',
      });
    }
  };

  const setExactStock = async (id: string, quantity: number | null) => {
    try {
      const { error } = await supabase
        .from('rewards')
        .update({ stock_quantity: quantity })
        .eq('id', id);

      if (error) throw error;
      
      setRewards(prev => prev.map(r => r.id === id ? { ...r, stock_quantity: quantity } : r));
      toast({ title: 'Stock Updated' });
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to update stock',
        variant: 'destructive',
      });
    }
  };

  // Inline field update with undo support
  const [lastInlineEdit, setLastInlineEdit] = useState<{
    rewardId: string;
    field: string;
    oldValue: any;
    newValue: any;
  } | null>(null);

  const updateRewardField = async (rewardId: string, field: string, value: any) => {
    const reward = rewards.find(r => r.id === rewardId);
    if (!reward) throw new Error('Reward not found');

    const oldValue = (reward as any)[field];
    // One cost, not two: the inline cost cell saves cost and claims_required together.
    const oldClaimsRequired = (reward as any).claims_required ?? null;
    const changes = field === 'cost'
      ? { cost: value, claims_required: value }
      : { [field]: value };
    
    const { error } = await supabase
      .from('rewards')
      .update(changes)
      .eq('id', rewardId);

    if (error) throw error;

    setRewards(prev => prev.map(r => 
      r.id === rewardId ? { ...r, ...changes } : r
    ));

    // Store for undo
    setLastInlineEdit({ rewardId, field, oldValue, newValue: value });

    // Show toast with undo option
    toast({
      title: 'Reward updated',
      description: `${field.replace(/_/g, ' ')} changed`,
      action: (
        <Button
          variant="outline"
          size="sm"
          className="gap-1"
          onClick={() => undoInlineEdit(rewardId, field, oldValue, oldClaimsRequired)}
        >
          <Undo2 className="w-3 h-3" />
          Undo
        </Button>
      ),
    });
  };

  const undoInlineEdit = async (rewardId: string, field: string, oldValue: any, oldClaimsRequired: any = null) => {
    try {
      // Undoing a cost edit restores cost and claims_required together.
      const changes = field === 'cost'
        ? { cost: oldValue, claims_required: oldClaimsRequired }
        : { [field]: oldValue };
      const { error } = await supabase
        .from('rewards')
        .update(changes)
        .eq('id', rewardId);

      if (error) throw error;

      setRewards(prev => prev.map(r => 
        r.id === rewardId ? { ...r, ...changes } : r
      ));

      setLastInlineEdit(null);
      toast({ title: 'Change undone' });
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to undo',
        variant: 'destructive',
      });
    }
  };

  // Bulk actions
  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(new Set(filteredRewards.map(r => r.id)));
    } else {
      setSelectedIds(new Set());
    }
  };

  const handleSelectOne = (id: string, checked: boolean) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (checked) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  };

  const bulkAction = async (action: 'activate' | 'deactivate' | 'feature' | 'unfeature') => {
    if (selectedIds.size === 0) return;
    
    const updates: Record<string, boolean> = {};
    if (action === 'activate') updates.is_active = true;
    if (action === 'deactivate') updates.is_active = false;
    if (action === 'feature') updates.is_featured = true;
    if (action === 'unfeature') updates.is_featured = false;
    
    try {
      const { error } = await supabase
        .from('rewards')
        .update(updates)
        .in('id', Array.from(selectedIds));

      if (error) throw error;
      
      toast({ title: 'Success', description: `Updated ${selectedIds.size} rewards` });
      setSelectedIds(new Set());
      loadRewards();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to update rewards',
        variant: 'destructive',
      });
    }
  };

  // Bulk sponsorship
  const handleBulkSponsor = async () => {
    if (selectedIds.size === 0) return;
    
    // Validate required fields
    if (!bulkSponsorData.sponsor_name || !bulkSponsorData.sponsor_logo || 
        !bulkSponsorData.sponsor_start_date || !bulkSponsorData.sponsor_end_date) {
      toast({
        title: 'Validation Error',
        description: 'Please fill in all required fields',
        variant: 'destructive',
      });
      return;
    }

    // Validate dates
    if (new Date(bulkSponsorData.sponsor_end_date) < new Date(bulkSponsorData.sponsor_start_date)) {
      toast({
        title: 'Validation Error',
        description: 'End date must be after start date',
        variant: 'destructive',
      });
      return;
    }

    setBulkSponsorSaving(true);
    try {
      const { error } = await supabase
        .from('rewards')
        .update({
          sponsor_enabled: true,
          sponsor_name: bulkSponsorData.sponsor_name,
          sponsor_logo: bulkSponsorData.sponsor_logo,
          sponsor_link: bulkSponsorData.sponsor_link || null,
          sponsor_start_date: bulkSponsorData.sponsor_start_date,
          sponsor_end_date: bulkSponsorData.sponsor_end_date,
        })
        .in('id', Array.from(selectedIds));

      if (error) throw error;
      
      toast({ 
        title: 'Sponsorship Applied', 
        description: `Added "${bulkSponsorData.sponsor_name}" sponsorship to ${selectedIds.size} rewards` 
      });
      setSelectedIds(new Set());
      setShowBulkSponsorModal(false);
      setBulkSponsorData({
        sponsor_name: '',
        sponsor_logo: '',
        sponsor_link: '',
        sponsor_start_date: '',
        sponsor_end_date: '',
      });
      loadRewards();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to apply sponsorship',
        variant: 'destructive',
      });
    } finally {
      setBulkSponsorSaving(false);
    }
  };

  const handleRemoveBulkSponsorship = async () => {
    if (selectedIds.size === 0) return;

    try {
      const { error } = await supabase
        .from('rewards')
        .update({
          sponsor_enabled: false,
          sponsor_name: null,
          sponsor_logo: null,
          sponsor_link: null,
          sponsor_start_date: null,
          sponsor_end_date: null,
        })
        .in('id', Array.from(selectedIds));

      if (error) throw error;
      
      toast({ 
        title: 'Sponsorship Removed', 
        description: `Removed sponsorship from ${selectedIds.size} rewards` 
      });
      setSelectedIds(new Set());
      loadRewards();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to remove sponsorship',
        variant: 'destructive',
      });
    }
  };

  // Gift to user
  const searchUsers = async (query: string) => {
    if (query.length < 2) {
      setGiftUsers([]);
      return;
    }
    
    const { data } = await supabase
      .from('profiles')
      .select('id, email, full_name')
      .or(`email.ilike.%${query}%,full_name.ilike.%${query}%`)
      .limit(10);
    
    setGiftUsers(data || []);
  };

  const handleGiftReward = async () => {
    if (!giftReward || !selectedGiftUser) return;
    
    setGiftingInProgress(true);
    try {
      const { data, error } = await supabase.rpc('admin_gift_reward', {
        p_user_id: selectedGiftUser.id,
        p_reward_id: giftReward.id,
        p_admin_notes: `Gifted by admin`
      });

      if (error) throw error;
      
      const result = data as { success: boolean; error?: string };
      if (!result.success) throw new Error(result.error || 'Failed to gift reward');

      toast({
        title: 'Reward Gifted', 
        description: `${giftReward.title} gifted to ${selectedGiftUser.email}` 
      });
      setShowGiftModal(false);
      setGiftReward(null);
      setSelectedGiftUser(null);
      setGiftUserSearch('');
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to gift reward',
        variant: 'destructive',
      });
    } finally {
      setGiftingInProgress(false);
    }
  };

  // Delete reward
  const confirmDelete = async (reward: Reward) => {
    // Check claim count
    const { count } = await supabase
      .from('rewards_claims')
      .select('*', { count: 'exact', head: true })
      .eq('reward_id', reward.id);
    
    setDeleteReward(reward);
    setDeleteClaimCount(count || 0);
    setShowDeleteModal(true);
  };

  const handleDelete = async () => {
    if (!deleteReward) return;

    try {
      const { error } = await supabase
        .from('rewards')
        .delete()
        .eq('id', deleteReward.id);

      if (error) throw error;

      // Delete image from storage if exists
      if (deleteReward.image_url) {
        const imagePath = deleteReward.image_url.split('/').pop();
        if (imagePath) {
          await supabase.storage.from('reward-images').remove([`rewards/${imagePath}`]);
        }
      }

      toast({ title: 'Success', description: 'Reward deleted successfully' });
      setShowDeleteModal(false);
      setDeleteReward(null);
      loadRewards();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to delete reward',
        variant: 'destructive',
      });
    }
  };

  // Image handling - multiple images support
  const handleSave = async () => {
    // Validate tier pricing if enabled
    if (tierPricingEnabled && tierPricing) {
      const validation = validateTierPricing(tierPricing, formData.cost, true);
      if (!validation.isValid) {
        toast({
          title: 'Tier Pricing Error',
          description: validation.errors[0] || 'Invalid tier pricing configuration',
          variant: 'destructive',
        });
        return;
      }
    }

    try {
      setUploading(true);

      // Determine primary image from gallery
      const primaryImageUrl = galleryImages.length > 0
        ? (galleryImages[0].file ? null : galleryImages[0].url) // Will be set after upload
        : null;

      // Build the data to save, including tier pricing
      // TIER COLUMN CONSOLIDATION: write all 3 columns for now
      // (min_tier_required is the v2 canonical, others are legacy
      // / mirrors). Drop legacy columns in a follow-up migration.
      const rehearsalIds = pageFields.rehearsal_ids_text.split(/[\s,]+/).map((v) => v.trim()).filter(Boolean);
      const badId = rehearsalIds.find((v) => !ACCOUNT_ID_RE.test(v));
      if (badId) {
        toast({ title: 'Rehearsal accounts', description: `"${badId}" is not an account id.`, variant: 'destructive' });
        setUploading(false);
        return;
      }
      const { rehearsal_ids_text: _ids, ...pageColumns } = pageFields;

      const dataToSave: any = {
        ...formData,
        ...pageColumns,
        credit_line: pageColumns.credit_line?.trim() || null,
        story: pageColumns.story?.trim() || null,
        rehearsal_user_ids: rehearsalIds,
        image_url: primaryImageUrl,
        status_tier_claims_cost: tierPricingEnabled && tierPricing ? tierPricing : null,
        min_tier_required: formData.min_status_tier,
      };

      let savedRewardId: string;

      if (editingReward) {
        const { error } = await supabase.from('rewards').update(dataToSave).eq('id', editingReward.id);
        if (error) throw error;
        savedRewardId = editingReward.id;
      } else if (dataToSave.is_rehearsal === true) {
        // A rehearsal reward is written in one step with its flag and its
        // accounts already set, so it is never readable by anyone else.
        const { data: created, error: createErr } = await supabase
          .from('rewards')
          .insert({ ...dataToSave, is_rehearsal: true, rehearsal_user_ids: rehearsalIds, reward_origin: 'admin_manual' })
          .select('id')
          .single();
        if (createErr) throw createErr;
        savedRewardId = created.id;
      } else {
        // Route admin-created rewards through reward_submissions so the
        // publish trigger creates the rewards row with reward_origin set.
        // We then UPDATE the new rewards row with the admin-only fields
        // (sponsor_*, token_*, brand_id, scheduling, etc.) that the
        // trigger doesn't copy.
        const { data: { user: authUser } } = await supabase.auth.getUser();
        if (!authUser?.id) throw new Error('Not authenticated');

        const { data: submission, error: subError } = await supabase
          .from('reward_submissions')
          .insert({
            user_id: authUser.id,
            title: dataToSave.title,
            description: dataToSave.description,
            category: dataToSave.category,
            image_url: dataToSave.image_url ?? null,
            stock_quantity: dataToSave.stock_quantity ?? null,
            reward_origin: 'admin_manual',
            is_brand_submission: false,
            claims_required: dataToSave.cost,
            claim_value_at_submission: dataToSave.cost,
            required_status_tier: dataToSave.min_status_tier ?? null,
            // Legacy NOT NULL fields
            lock_rate: '360',
            reward_type: 'digital',
            nctr_value: 0,
            claim_passes_required: dataToSave.cost,
            status: 'approved',
          })
          .select('id')
          .single();
        if (subError) throw subError;

        const { data: createdReward, error: lookupErr } = await supabase
          .from('rewards')
          .select('id')
          .eq('submission_id', submission.id)
          .maybeSingle();
        if (lookupErr) throw lookupErr;
        if (!createdReward?.id) throw new Error('Reward was not created by the publish trigger');
        savedRewardId = createdReward.id;

        // Apply admin-only fields the trigger doesn't copy.
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { title, description, category, cost, image_url, stock_quantity, ...extras } = dataToSave;
        if (Object.keys(extras).length > 0) {
          const { error: updErr } = await supabase
            .from('rewards')
            .update(extras)
            .eq('id', savedRewardId);
          if (updErr) throw updErr;
        }
      }

      // Save gallery images to reward_images table
      if (galleryImages.length > 0) {
        const { primaryUrl } = await saveGalleryImages(savedRewardId, galleryImages);
        // Update the primary image_url on the reward for backwards compat
        if (primaryUrl) {
          await supabase.from('rewards').update({ image_url: primaryUrl }).eq('id', savedRewardId);
        }
      }

      toast({ title: 'Success', description: editingReward ? 'Reward updated successfully' : 'Reward created successfully' });
      setShowModal(false);
      setGalleryImages([]);
      setTierPricingEnabled(false);
      setTierPricing(null);
      loadRewards();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message || 'Failed to save reward', variant: 'destructive' });
    } finally {
      setUploading(false);
    }
  };

  const getStockRowClass = (stock: number | null) => {
    if (stock === null) return '';
    if (stock === 0) return 'bg-red-500/10';
    if (stock < 5) return 'bg-amber-500/10';
    return '';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold">Rewards Management</h2>
          <p className="text-muted-foreground mt-1">Create and manage all rewards including sponsored</p>
        </div>
        <PermissionGate permission="rewards_create">
          <Button onClick={() => handleOpenModal()} size="lg" className="gap-2">
            <Plus className="w-5 h-5" />
            Add Reward
          </Button>
        </PermissionGate>
      </div>

      {/* Quick Filter Tabs */}
      <Tabs value={quickFilterTab} onValueChange={setQuickFilterTab} className="w-full">
        <TabsList className="w-full justify-start h-auto flex-wrap gap-1 bg-muted/50 p-1">
          {QUICK_FILTER_TABS.map((tab) => (
            <TabsTrigger 
              key={tab.value} 
              value={tab.value}
              className="gap-2 data-[state=active]:bg-background"
            >
              {tab.icon && <tab.icon className="w-4 h-4" />}
              {tab.label}
              {tab.value === 'sponsored' && (
                <Badge variant="secondary" className="ml-1 text-xs">
                  {rewards.filter(r => r.sponsor_enabled).length}
                </Badge>
              )}
              {tab.value === 'featured' && (
                <Badge variant="secondary" className="ml-1 text-xs">
                  {rewards.filter(r => r.is_featured).length}
                </Badge>
              )}
              {tab.value === 'showcase' && (
                <Badge variant="secondary" className="ml-1 text-xs">
                  {rewards.filter(r => r.show_in_showcase).length}
                </Badge>
              )}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {/* Filters & Order Mode Toggle */}
      <Card>
        <CardContent className="p-4 space-y-4">
          <div className="flex flex-col lg:flex-row gap-4">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
              <Input
                placeholder="Search by title..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="w-full lg:w-44">
                <SelectValue placeholder="Category" />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES.map(cat => (
                  <SelectItem key={cat.value} value={cat.value}>{cat.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full lg:w-44">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                {STATUS_FILTERS.map(status => (
                  <SelectItem key={status.value} value={status.value}>{status.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={statusAccessFilter} onValueChange={setStatusAccessFilter}>
              <SelectTrigger className="w-full lg:w-48">
                <SelectValue placeholder="Status Access" />
              </SelectTrigger>
              <SelectContent>
                {STATUS_ACCESS_FILTERS.map(access => (
                  <SelectItem key={access.value} value={access.value}>{access.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          
          {/* Order Mode Toggle */}
          <div className="pt-4 border-t space-y-3">
            <div className="flex items-center gap-3">
              <Switch 
                id="order-mode"
                checked={orderMode}
                onCheckedChange={setOrderMode}
              />
              <label htmlFor="order-mode" className="text-sm font-medium cursor-pointer flex items-center gap-2">
                <GripVertical className="w-4 h-4" />
                Reorder Mode
              </label>
              {orderMode && (
                <Badge variant="outline" className="text-xs">Drag rows to reorder</Badge>
              )}
            </div>
            {hasOrderChanges && (
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant="outline" className="bg-warning/10 text-warning border-warning/20">
                  <AlertTriangle className="w-3 h-3 mr-1" />
                  Unsaved Changes
                </Badge>
                <Button size="sm" onClick={saveOrderChanges} disabled={savingOrder}>
                  {savingOrder ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Save className="w-4 h-4 mr-1" />}
                  Save Order
                </Button>
                <Button variant="outline" size="sm" onClick={discardOrderChanges}>
                  <RotateCcw className="w-4 h-4 mr-1" />
                  Discard
                </Button>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Bulk Actions */}
      {selectedIds.size > 0 && (
        <div className="flex flex-wrap items-center gap-4 p-4 bg-primary/5 border rounded-lg">
          <span className="font-medium">{selectedIds.size} selected</span>
          <div className="flex flex-wrap gap-2">
            {orderMode && (
              <>
                <Button size="sm" variant="outline" onClick={() => moveSelectedToPosition('top')} className="gap-1">
                  <ArrowUp className="w-3 h-3" />
                  Move to Top
                </Button>
                <Button size="sm" variant="outline" onClick={() => moveSelectedToPosition('bottom')} className="gap-1">
                  <ArrowDown className="w-3 h-3" />
                  Move to Bottom
                </Button>
                <div className="h-6 w-px bg-border mx-1" />
              </>
            )}
            <Button size="sm" variant="outline" onClick={() => bulkAction('activate')}>Activate</Button>
            <Button size="sm" variant="outline" onClick={() => bulkAction('deactivate')}>Deactivate</Button>
            <Button size="sm" variant="outline" onClick={() => bulkAction('feature')}>Feature</Button>
            <Button size="sm" variant="outline" onClick={() => bulkAction('unfeature')}>Unfeature</Button>
            <div className="h-6 w-px bg-border mx-1" />
            <Button size="sm" variant="outline" onClick={() => setShowBulkTierPricingModal(true)} className="gap-1">
              <DollarSign className="w-3 h-3" />
              Set Tier Pricing
            </Button>
            <Button size="sm" variant="outline" onClick={() => setShowBulkSponsorModal(true)} className="gap-1">
              <Megaphone className="w-3 h-3" />
              Add Sponsor
            </Button>
            <Button size="sm" variant="outline" onClick={handleRemoveBulkSponsorship}>
              Remove Sponsor
            </Button>
          </div>
          <Button size="sm" variant="ghost" onClick={() => setSelectedIds(new Set())}>Clear Selection</Button>
        </div>
      )}

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                {orderMode && <TableHead className="w-10"></TableHead>}
                <TableHead className="w-12">
                  <Checkbox 
                    checked={selectedIds.size === filteredRewards.length && filteredRewards.length > 0}
                    onCheckedChange={handleSelectAll}
                  />
                </TableHead>
                <TableHead className="w-14">Image</TableHead>
                <TableHead className="cursor-pointer" onClick={() => handleSort('title')}>
                  Title <SortIcon field="title" />
                </TableHead>
                <TableHead>Category</TableHead>
                <TableHead className="cursor-pointer text-right" onClick={() => handleSort('cost')}>
                  Cost <SortIcon field="cost" />
                </TableHead>
                <TableHead className="cursor-pointer text-center" onClick={() => handleSort('stock_quantity')}>
                  Stock <SortIcon field="stock_quantity" />
                </TableHead>
                <TableHead className="cursor-pointer text-center" onClick={() => handleSort('claim_count')}>
                  <ShoppingCart className="w-4 h-4 inline mr-1" />
                  Claims <SortIcon field="claim_count" />
                </TableHead>
                <TableHead className="cursor-pointer text-center" onClick={() => handleSort('wishlist_count')}>
                  <Heart className="w-4 h-4 inline mr-1" />
                  Wishlist <SortIcon field="wishlist_count" />
                </TableHead>
                <TableHead className="text-center">Featured</TableHead>
                <TableHead className="text-center">BH Showcase</TableHead>
                <TableHead className="text-center w-[60px]">Order</TableHead>
                <TableHead className="text-center">Sponsor</TableHead>
                <TableHead className="text-center">Active</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell><Skeleton className="h-4 w-4" /></TableCell>
                    <TableCell><Skeleton className="h-10 w-10 rounded" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-32" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-20" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-16" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-20" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-12" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-12" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-10" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-10" /></TableCell>
                    <TableCell><Skeleton className="h-8 w-8" /></TableCell>
                  </TableRow>
                ))
              ) : filteredRewards.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={12} className="text-center py-12">
                    <Package className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
                    <p className="font-medium">No rewards found</p>
                    <p className="text-sm text-muted-foreground mt-1">Try adjusting your filters or create a new reward</p>
                  </TableCell>
                </TableRow>
              ) : (
                filteredRewards.map((reward) => (
                  <TableRow 
                    key={reward.id} 
                    className={cn(
                      getStockRowClass(reward.stock_quantity),
                      orderMode && draggedId === reward.id && 'opacity-50',
                      orderMode && dragOverId === reward.id && 'border-t-2 border-primary'
                    )}
                    draggable={orderMode}
                    onDragStart={(e) => handleRowDragStart(e, reward.id)}
                    onDragOver={(e) => handleRowDragOver(e, reward.id)}
                    onDragLeave={handleRowDragLeave}
                    onDrop={(e) => handleRowDrop(e, reward.id)}
                  >
                    {orderMode && (
                      <TableCell className="cursor-grab active:cursor-grabbing">
                        <GripVertical className="w-4 h-4 text-muted-foreground" />
                      </TableCell>
                    )}
                    <TableCell>
                      <Checkbox 
                        checked={selectedIds.has(reward.id)}
                        onCheckedChange={(checked) => handleSelectOne(reward.id, checked as boolean)}
                      />
                    </TableCell>
                    <TableCell>
                      <RewardImageUpload
                        rewardId={reward.id}
                        currentImageUrl={reward.image_url}
                        onUploaded={(url) => {
                          setRewards(prev => prev.map(r => r.id === reward.id ? { ...r, image_url: url } : r));
                        }}
                        compact
                      />
                    </TableCell>
                    <TableCell className="max-w-[200px]">
                      <div className="flex items-center gap-2">
                        <EditableCell
                          type="text"
                          value={reward.title}
                          onSave={(val) => updateRewardField(reward.id, 'title', val)}
                          className="font-medium truncate"
                        />
                        {/* Scheduling indicator */}
                        {(reward.publish_at || reward.unpublish_at) && (
                          <span title={
                            reward.publish_at && new Date(reward.publish_at) > new Date() 
                              ? `Scheduled: ${new Date(reward.publish_at).toLocaleDateString()}`
                              : reward.unpublish_at 
                                ? `Expires: ${new Date(reward.unpublish_at).toLocaleDateString()}`
                                : 'Scheduled'
                          }>
                            <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          </span>
                        )}
                        {/* Tier pricing indicator */}
                        {reward.status_tier_claims_cost && Object.keys(reward.status_tier_claims_cost).length > 0 && (
                          <span title="Has tier pricing">
                            <DollarSign className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <EditableCell
                        type="dropdown"
                        value={reward.category}
                        onSave={(val) => updateRewardField(reward.id, 'category', val)}
                        options={CATEGORIES.filter(c => c.value !== 'all').map(c => ({ value: c.value, label: c.label }))}
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <EditableCell
                        type="number"
                        value={reward.cost}
                        onSave={(val) => updateRewardField(reward.id, 'cost', val)}
                        min={0}
                      />
                    </TableCell>
                    <TableCell className="text-center">
                      {reward.stock_quantity === null ? (
                        <Badge variant="secondary">Unlimited</Badge>
                      ) : (
                        <div className="flex items-center justify-center gap-1">
                          <Button 
                            variant="ghost" 
                            size="icon" 
                            className="h-6 w-6"
                            onClick={() => adjustStock(reward.id, -1)}
                            disabled={reward.stock_quantity === 0}
                          >
                            <Minus className="w-3 h-3" />
                          </Button>
                          <Popover>
                            <PopoverTrigger asChild>
                              <Button variant="ghost" size="sm" className={cn(
                                "h-6 min-w-8 px-2",
                                reward.stock_quantity === 0 && "text-red-600 font-bold",
                                reward.stock_quantity !== null && reward.stock_quantity < 5 && reward.stock_quantity > 0 && "text-amber-600 font-medium"
                              )}>
                                {reward.stock_quantity}
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-48 p-3">
                              <div className="space-y-2">
                                <Label>Set Stock Quantity</Label>
                                <div className="flex gap-2">
                                  <Input 
                                    type="number" 
                                    defaultValue={reward.stock_quantity ?? ''} 
                                    placeholder="Unlimited"
                                    id={`stock-${reward.id}`}
                                  />
                                  <Button size="sm" onClick={() => {
                                    const input = document.getElementById(`stock-${reward.id}`) as HTMLInputElement;
                                    const val = input.value ? parseInt(input.value) : null;
                                    setExactStock(reward.id, val);
                                  }}>Set</Button>
                                </div>
                              </div>
                            </PopoverContent>
                          </Popover>
                          <Button 
                            variant="ghost" 
                            size="icon" 
                            className="h-6 w-6"
                            onClick={() => adjustStock(reward.id, 1)}
                          >
                            <Plus className="w-3 h-3" />
                          </Button>
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant={reward.claim_count > 0 ? "default" : "secondary"}>
                        {reward.claim_count}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant={reward.wishlist_count > 0 ? "default" : "secondary"}>
                        {reward.wishlist_count}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-center">
                      <EditableCell
                        type="toggle"
                        value={reward.is_featured}
                        onSave={(val) => updateRewardField(reward.id, 'is_featured', val)}
                      />
                    </TableCell>
                    <TableCell className="text-center">
                      <EditableCell
                        type="toggle"
                        value={reward.show_in_showcase}
                        onSave={(val) => updateRewardField(reward.id, 'show_in_showcase', val)}
                      />
                    </TableCell>
                    <TableCell className="text-center">
                      <EditableCell
                        type="number"
                        value={reward.showcase_order ?? 99}
                        onSave={(val) => updateRewardField(reward.id, 'showcase_order', val)}
                        min={1}
                        max={99}
                        className="w-[40px] text-center text-xs"
                      />
                    </TableCell>
                    <TableCell className="text-center">
                      <div className="flex items-center justify-center gap-2">
                        <Switch
                          checked={reward.sponsor_enabled}
                          onCheckedChange={() => toggleSponsorship(reward.id, reward.sponsor_enabled)}
                          disabled={!reward.sponsor_name}
                        />
                        {reward.sponsor_enabled && reward.sponsor_name && (
                          (() => {
                            const sponsorStatus = getSponsorshipStatus({
                              sponsor_enabled: reward.sponsor_enabled,
                              sponsor_name: reward.sponsor_name,
                              sponsor_logo: reward.sponsor_logo,
                              sponsor_link: reward.sponsor_link,
                              sponsor_start_date: reward.sponsor_start_date,
                              sponsor_end_date: reward.sponsor_end_date,
                            });
                            const display = formatSponsorshipStatus(sponsorStatus);
                            return (
                              <Popover>
                                <PopoverTrigger asChild>
                                  <Badge 
                                    variant={display.variant} 
                                    className={cn("text-xs cursor-pointer", display.className)}
                                  >
                                    <Megaphone className="w-3 h-3 mr-1" />
                                    {reward.sponsor_name.substring(0, 8)}
                                    {reward.sponsor_name.length > 8 && '...'}
                                  </Badge>
                                </PopoverTrigger>
                                <PopoverContent className="w-64 p-3">
                                  <div className="space-y-2">
                                    <div className="flex items-center gap-2">
                                      {reward.sponsor_logo && (
                                        <img 
                                          src={reward.sponsor_logo} 
                                          alt={reward.sponsor_name} 
                                          className="h-6 w-auto object-contain"
                                        />
                                      )}
                                      <span className="font-medium">{reward.sponsor_name}</span>
                                    </div>
                                    <div className="text-xs text-muted-foreground space-y-1">
                                      <div>Status: <Badge variant={display.variant} className={cn("text-xs ml-1", display.className)}>{display.label}</Badge></div>
                                      {reward.sponsor_start_date && (
                                        <div>Start: {new Date(reward.sponsor_start_date).toLocaleDateString()}</div>
                                      )}
                                      {reward.sponsor_end_date && (
                                        <div>End: {new Date(reward.sponsor_end_date).toLocaleDateString()}</div>
                                      )}
                                      {reward.sponsor_link && (
                                        <div className="truncate">Link: {reward.sponsor_link}</div>
                                      )}
                                    </div>
                                  </div>
                                </PopoverContent>
                              </Popover>
                            );
                          })()
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-center">
                      <EditableCell
                        type="toggle"
                        value={reward.is_active}
                        onSave={(val) => updateRewardField(reward.id, 'is_active', val)}
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <PermissionGate permission="rewards_edit">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => handleOpenModal(reward)}
                            title="Edit all fields"
                          >
                            <Pencil className="w-4 h-4" />
                          </Button>
                        </PermissionGate>
                        <PermissionGate permission="rewards_create">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => handleDuplicate(reward)}
                            title="Duplicate reward"
                          >
                            <Copy className="w-4 h-4" />
                          </Button>
                        </PermissionGate>
                        <PermissionGate permission="rewards_delete">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive hover:text-destructive"
                            onClick={() => confirmDelete(reward)}
                            title="Delete reward"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </PermissionGate>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8">
                              <MoreHorizontal className="w-4 h-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-48 bg-popover border border-border shadow-lg z-50">
                            <PermissionGate permission="rewards_edit">
                              <DropdownMenuItem onClick={() => handleOpenModal(reward)}>
                                <Pencil className="w-4 h-4 mr-2" />
                                Edit Reward
                              </DropdownMenuItem>
                            </PermissionGate>
                            <DropdownMenuItem onClick={() => window.open(`/rewards/${reward.id}`, '_blank')}>
                              <ExternalLink className="w-4 h-4 mr-2" />
                              View in Marketplace
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => {
                              setGiftReward(reward);
                              setShowGiftModal(true);
                            }}>
                              <Gift className="w-4 h-4 mr-2" />
                              Gift to User
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Edit/Create Modal */}
      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingReward ? 'Edit Reward' : 'Create Reward'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {/* Image Gallery */}
            <RewardImageGallery
              images={galleryImages}
              onChange={setGalleryImages}
              disabled={uploading}
            />

            <div className="space-y-2">
              <Label htmlFor="title">Title</Label>
              <Input id="title" value={formData.title} onChange={(e) => setFormData({ ...formData, title: e.target.value })} />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea id="description" value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} rows={3} />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Category</Label>
                <Select value={formData.category} onValueChange={(v) => setFormData({ ...formData, category: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.filter(c => c.value !== 'all').map(cat => (
                      <SelectItem key={cat.value} value={cat.value}>{cat.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Reward Dollar Value ($)</Label>
                <Input 
                  type="number" 
                  step="0.01"
                  value={(formData as any).dollar_value ?? ''} 
                  placeholder="e.g. 25.00"
                  onChange={(e) => {
                    const dollarVal = e.target.value ? parseFloat(e.target.value) : null;
                    setFormData({ 
                      ...formData, 
                      cost: dollarVal ? Math.ceil(dollarVal / 5) : formData.cost,
                      ...(dollarVal !== null ? { dollar_value: dollarVal } : {}) 
                    } as any);
                  }} 
                />
                <p className="text-xs text-muted-foreground">Auto-fills claim cost as ⌈dollar_value ÷ 5⌉</p>
              </div>
              <div className="space-y-2">
                <Label>Cost (claims)</Label>
                <Input type="number" value={formData.cost} onChange={(e) => setFormData({ ...formData, cost: parseInt(e.target.value) || 0 })} />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Stock Quantity (empty for unlimited)</Label>
              <Input type="number" value={formData.stock_quantity ?? ''} placeholder="Unlimited" onChange={(e) => setFormData({ ...formData, stock_quantity: e.target.value ? parseInt(e.target.value) : null })} />
            </div>

            <div className="space-y-2">
              <Label>Brand (optional)</Label>
              <Select value={formData.brand_id || 'none'} onValueChange={(v) => setFormData({ ...formData, brand_id: v === 'none' ? null : v })}>
                <SelectTrigger><SelectValue placeholder="No specific brand" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No specific brand</SelectItem>
                  {brands.map(brand => (
                    <SelectItem key={brand.id} value={brand.id}>{brand.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Reward page: credit, story, early window, rehearsal */}
            <div className="space-y-4 pt-4 border-t">
              <Label className="text-base font-semibold">Reward page</Label>
              <div className="space-y-2">
                <Label>Credit kind</Label>
                <Select value={pageFields.credit_kind || 'none'} onValueChange={(v) => setPageFields({ ...pageFields, credit_kind: v === 'none' ? null : (v as RewardPageFields['credit_kind']) })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    <SelectItem value="everyday">Everyday</SelectItem>
                    <SelectItem value="official">Official</SelectItem>
                    <SelectItem value="direct">Direct</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Credit line</Label>
                <Input value={pageFields.credit_line || ''} placeholder="One sentence shown under the credit" onChange={(e) => setPageFields({ ...pageFields, credit_line: e.target.value || null })} />
              </div>
              <div className="space-y-2">
                <Label>Story</Label>
                <Textarea value={pageFields.story || ''} rows={3} placeholder="Why it's here" onChange={(e) => setPageFields({ ...pageFields, story: e.target.value || null })} />
              </div>
              <div className="space-y-2">
                <Label>Early access statuses</Label>
                <div className="flex flex-wrap gap-4">
                  {EARLY_ACCESS_STATUSES.map((status) => (
                    <label key={status} className="flex items-center gap-2 text-sm capitalize cursor-pointer">
                      <input
                        type="checkbox"
                        checked={pageFields.early_access_statuses.includes(status)}
                        onChange={(e) => setPageFields({
                          ...pageFields,
                          early_access_statuses: e.target.checked
                            ? EARLY_ACCESS_STATUSES.filter((x) => x === status || pageFields.early_access_statuses.includes(x))
                            : pageFields.early_access_statuses.filter((x) => x !== status),
                        })}
                      />
                      {status}
                    </label>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <Label>Opens to everyone on</Label>
                <Input
                  type="date"
                  value={pageFields.opens_to_all_at ? new Date(pageFields.opens_to_all_at).toLocaleDateString('en-CA') : ''}
                  onChange={(e) => setPageFields({ ...pageFields, opens_to_all_at: e.target.value ? new Date(`${e.target.value}T00:00:00`).toISOString() : null })}
                />
              </div>
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input type="checkbox" checked={pageFields.is_rehearsal} onChange={(e) => setPageFields({ ...pageFields, is_rehearsal: e.target.checked })} />
                Rehearsal (hidden from every list; only the accounts below can open it)
              </label>
              <div className="space-y-2">
                <Label>Rehearsal accounts</Label>
                <Textarea value={pageFields.rehearsal_ids_text} rows={2} placeholder="Account ids, one per line" className="font-mono text-xs" onChange={(e) => setPageFields({ ...pageFields, rehearsal_ids_text: e.target.value })} />
              </div>
            </div>

            {/* Status Tier Eligibility */}
            <div className="space-y-2">
              <Label className="flex items-center gap-2">
                <Shield className="w-4 h-4" />
                Minimum Status Level
              </Label>
              <p className="text-xs text-muted-foreground">Restrict who can claim based on Crescendo Status</p>
              <Select 
                value={formData.min_status_tier || 'none'} 
                onValueChange={(v) => setFormData({ ...formData, min_status_tier: v === 'none' ? null : v })}
              >
                <SelectTrigger><SelectValue placeholder="All Members" /></SelectTrigger>
                <SelectContent>
                  {STATUS_TIER_OPTIONS.map(tier => (
                    <SelectItem key={tier.value} value={tier.value}>
                      <div className="flex flex-col">
                        <span>{tier.label}</span>
                        <span className="text-xs text-muted-foreground">{tier.description}</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Monthly Drop Toggle */}
            <div className="space-y-4 pt-4 border-t">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-base font-semibold flex items-center gap-2">
                    <Calendar className="w-4 h-4" /> Make this a Monthly Drop
                  </Label>
                  <p className="text-xs text-muted-foreground mt-1">Set publish/unpublish dates to feature as a limited-time drop</p>
                </div>
                <Switch 
                  checked={!!(formData.publish_at && formData.unpublish_at)} 
                  onCheckedChange={(checked) => {
                    if (checked) {
                      const now = new Date();
                      const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);
                      setFormData({ 
                        ...formData, 
                        publish_at: now.toISOString().slice(0, 16),
                        unpublish_at: endOfMonth.toISOString().slice(0, 16),
                      });
                    } else {
                      setFormData({ ...formData, publish_at: null, unpublish_at: null });
                    }
                  }}
                />
              </div>
              {formData.publish_at && formData.unpublish_at && (
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <Label className="text-sm">Publish At</Label>
                    <Input
                      type="datetime-local"
                      value={formData.publish_at?.slice(0, 16) || ''}
                      onChange={(e) => setFormData({ ...formData, publish_at: e.target.value ? new Date(e.target.value).toISOString() : null })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-sm">Unpublish At</Label>
                    <Input
                      type="datetime-local"
                      value={formData.unpublish_at?.slice(0, 16) || ''}
                      onChange={(e) => setFormData({ ...formData, unpublish_at: e.target.value ? new Date(e.target.value).toISOString() : null })}
                    />
                  </div>
                  <div className="col-span-2">
                    <Label className="text-sm">Minimum Status Tier for Drop</Label>
                    <Select 
                      value={formData.min_status_tier || 'none'} 
                      onValueChange={(v) => setFormData({ ...formData, min_status_tier: v === 'none' ? null : v })}
                    >
                      <SelectTrigger><SelectValue placeholder="All Members" /></SelectTrigger>
                      <SelectContent>
                        {STATUS_TIER_OPTIONS.map(t => (
                          <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}
            </div>

            {/* Tier-Based Pricing */}
            <div className="space-y-4 pt-4 border-t">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-base font-semibold flex items-center gap-2">
                    <Sparkles className="w-4 h-4" /> Tier-Based Pricing
                  </Label>
                  <p className="text-xs text-muted-foreground mt-1">Different prices for different membership tiers</p>
                </div>
                <Switch 
                  checked={tierPricingEnabled} 
                  onCheckedChange={(checked) => {
                    setTierPricingEnabled(checked);
                    if (checked && !tierPricing) {
                      setTierPricing({
                        bronze: formData.cost,
                        silver: formData.cost,
                        gold: formData.cost,
                        platinum: formData.cost,
                        diamond: formData.cost,
                      });
                    }
                  }} 
                />
              </div>
              {tierPricingEnabled && formData.cost > 0 && (
                <TierPricingEditor
                  baseCost={formData.cost}
                  pricing={tierPricing}
                  onChange={setTierPricing}
                  onValidationChange={setTierPricingValidation}
                  showValidation={true}
                />
              )}
              {tierPricingEnabled && formData.cost === 0 && (
                <p className="text-sm text-muted-foreground p-3 bg-muted rounded-lg">
                  Set a base cost above to configure tier pricing.
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="flex items-center space-x-2">
                <Switch id="active" checked={formData.is_active} onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })} />
                <Label htmlFor="active">Active</Label>
              </div>
              <div className="flex items-center space-x-2">
                <Switch id="featured" checked={formData.is_featured} onCheckedChange={(checked) => setFormData({ ...formData, is_featured: checked })} />
                <Label htmlFor="featured" className="flex items-center gap-1">
                  <Star className="w-4 h-4" /> Featured
                </Label>
              </div>
            </div>

            {/* BH Showcase Toggle */}
            <div className="space-y-1 pt-2">
              <div className="flex items-center space-x-2">
                <Switch id="showcase" checked={formData.show_in_showcase} onCheckedChange={(checked) => setFormData({ ...formData, show_in_showcase: checked })} />
                <Label htmlFor="showcase" className="flex items-center gap-1">
                  <Eye className="w-4 h-4" /> Feature in BH Showcase
                </Label>
              </div>
              <p className="text-xs text-muted-foreground pl-8">
                This reward will appear on the Bounty Hunter dashboard to show members what they're building toward. Choose rewards that tell a compelling story — subscriptions, experiences, premium products.
              </p>
            </div>

            {/* Powered By */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center space-x-2">
                <Switch
                  id="powered-by"
                  checked={(formData as any).show_powered_by || false}
                  onCheckedChange={(checked) => setFormData({ ...formData, show_powered_by: checked } as any)}
                />
                <Label htmlFor="powered-by" className="flex items-center gap-1">
                  <Sparkles className="w-4 h-4" /> Show Powered By
                </Label>
              </div>
              {(formData as any).show_powered_by && (
                <div className="space-y-1 pl-8">
                  <Label className="text-xs">Powered By Name</Label>
                  <Input
                    value={(formData as any).powered_by_name || ''}
                    placeholder="Brand name"
                    onChange={(e) => setFormData({ ...formData, powered_by_name: e.target.value || null } as any)}
                  />
                  <p className="text-xs text-muted-foreground">
                    Display "Powered by [name]" on this reward. Use only when a specific brand directly funds or contributes this reward.
                  </p>
                </div>
              )}
            </div>

            {/* Token Gating */}
            <div className="space-y-4 pt-4 border-t">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-base font-semibold flex items-center gap-2">
                    <Lock className="w-4 h-4" /> Token Gating
                  </Label>
                  <p className="text-xs text-muted-foreground mt-1">Require tokens to claim</p>
                </div>
                <Switch checked={formData.token_gated} onCheckedChange={(checked) => setFormData({ ...formData, token_gated: checked })} />
              </div>
              {formData.token_gated && (
                <div className="space-y-3 pl-4 border-l-2 border-primary/20">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs">Token Name</Label>
                      <Input value={formData.token_name || ''} onChange={(e) => setFormData({ ...formData, token_name: e.target.value })} placeholder="USDC" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Symbol</Label>
                      <Input value={formData.token_symbol || ''} onChange={(e) => setFormData({ ...formData, token_symbol: e.target.value })} placeholder="USDC" />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Contract Address</Label>
                    <Input value={formData.token_contract_address || ''} onChange={(e) => setFormData({ ...formData, token_contract_address: e.target.value })} placeholder="0x..." className="font-mono text-xs" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Min Balance</Label>
                    <Input type="number" value={formData.minimum_token_balance} onChange={(e) => setFormData({ ...formData, minimum_token_balance: parseInt(e.target.value) || 1 })} />
                  </div>
                </div>
              )}
            </div>

            {/* Sponsorship */}
            <SponsorshipEditor
              formData={{
                sponsor_enabled: formData.sponsor_enabled,
                sponsor_name: formData.sponsor_name,
                sponsor_logo: formData.sponsor_logo,
                sponsor_link: formData.sponsor_link,
                sponsor_start_date: formData.sponsor_start_date,
                sponsor_end_date: formData.sponsor_end_date,
              }}
              onChange={(updates) => setFormData({ ...formData, ...updates })}
            />

            {/* Delivery Configuration */}
            <div className="space-y-4 pt-4 border-t">
              <div className="flex items-center gap-2">
                <Truck className="w-4 h-4" />
                <Label className="text-base font-semibold">Delivery Configuration</Label>
              </div>
              
              <div className="space-y-3 pl-4 border-l-2 border-muted">
                {/* Delivery Method */}
                <div className="space-y-2">
                  <Label className="text-sm">Delivery Method</Label>
                  <Select 
                    value={formData.delivery_method} 
                    onValueChange={(v) => {
                      const method = v as DeliveryMethod;
                      // Auto-populate required fields based on method
                      const defaultFields = DELIVERY_METHOD_REQUIRED_FIELDS[method] || ['email'];
                      setFormData({ 
                        ...formData, 
                        delivery_method: method,
                        required_user_data: defaultFields
                      });
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(DELIVERY_METHOD_LABELS).map(([value, { label, description }]) => (
                        <SelectItem key={value} value={value}>
                          <div>
                            <span>{label}</span>
                            <span className="text-xs text-muted-foreground ml-2">- {description}</span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Required User Data */}
                <div className="space-y-2">
                  <Label className="text-sm">Required User Data</Label>
                  <p className="text-xs text-muted-foreground">Select what info is needed from users to claim this reward</p>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    {([
                      { field: 'email', label: 'Email Address' },
                      { field: 'phone', label: 'Phone Number' },
                      { field: 'shipping_address', label: 'Shipping Address' },
                      { field: 'wallet_address', label: 'Wallet Address' },
                      { field: 'twitter_handle', label: 'X (Twitter)' },
                      { field: 'instagram_handle', label: 'Instagram' },
                      { field: 'discord_username', label: 'Discord' },
                      { field: 'kick_username', label: 'Kick' },
                      { field: 'telegram_handle', label: 'Telegram' },
                      { field: 'youtube_channel', label: 'YouTube' },
                    ] as { field: RequiredDataField; label: string }[]).map(({ field, label }) => (
                      <div key={field} className="flex items-center space-x-2">
                        <Checkbox 
                          id={`field-${field}`}
                          checked={formData.required_user_data.includes(field)}
                          onCheckedChange={(checked) => {
                            if (checked) {
                              setFormData({
                                ...formData,
                                required_user_data: [...formData.required_user_data, field]
                              });
                            } else {
                              setFormData({
                                ...formData,
                                required_user_data: formData.required_user_data.filter(f => f !== field)
                              });
                            }
                          }}
                        />
                        <label htmlFor={`field-${field}`} className="text-xs cursor-pointer">
                          {label}
                        </label>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Delivery Instructions */}
                <div className="space-y-2">
                  <Label className="text-sm">Delivery Instructions (Optional)</Label>
                  <Textarea 
                    value={formData.delivery_instructions || ''}
                    onChange={(e) => setFormData({ ...formData, delivery_instructions: e.target.value || null })}
                    placeholder="Instructions shown to user after claiming (e.g., how to redeem, what to expect)..."
                    rows={2}
                  />
                </div>
              </div>
            </div>
          </div>
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button 
              type="button" 
              variant="outline" 
              onClick={() => setShowPreviewModal(true)}
              className="gap-2"
            >
              <Eye className="w-4 h-4" />
              Preview
            </Button>
            <div className="flex-1" />
            <Button variant="outline" onClick={() => setShowModal(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={uploading}>{uploading ? 'Uploading...' : editingReward ? 'Update' : 'Create'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Gift Modal */}
      <Dialog open={showGiftModal} onOpenChange={setShowGiftModal}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Gift className="w-5 h-5" /> Gift Reward
            </DialogTitle>
            <DialogDescription>Gift "{giftReward?.title}" to a user</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Search User</Label>
              <Input 
                placeholder="Search by email or name..." 
                value={giftUserSearch}
                onChange={(e) => {
                  setGiftUserSearch(e.target.value);
                  searchUsers(e.target.value);
                }}
              />
            </div>
            {giftUsers.length > 0 && (
              <div className="border rounded-lg divide-y max-h-48 overflow-y-auto">
                {giftUsers.map(user => (
                  <button
                    key={user.id}
                    onClick={() => setSelectedGiftUser(user)}
                    className={cn(
                      "w-full p-3 text-left hover:bg-muted transition-colors",
                      selectedGiftUser?.id === user.id && "bg-primary/10"
                    )}
                  >
                    <div className="font-medium">{user.full_name || 'No name'}</div>
                    <div className="text-sm text-muted-foreground">{user.email}</div>
                  </button>
                ))}
              </div>
            )}
            {selectedGiftUser && (
              <div className="p-3 bg-green-500/10 border border-green-500/20 rounded-lg">
                <p className="text-sm">
                  Gift to: <strong>{selectedGiftUser.full_name || selectedGiftUser.email}</strong>
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  This will add {giftReward?.cost} claims to their balance
                </p>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setShowGiftModal(false); setSelectedGiftUser(null); setGiftUserSearch(''); }}>Cancel</Button>
            <Button onClick={handleGiftReward} disabled={!selectedGiftUser || giftingInProgress}>
              {giftingInProgress ? 'Gifting...' : 'Gift Reward'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Modal */}
      <Dialog open={showDeleteModal} onOpenChange={setShowDeleteModal}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="w-5 h-5" /> Delete Reward
            </DialogTitle>
          </DialogHeader>
          <div className="py-4">
            {deleteClaimCount > 0 ? (
              <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-lg">
                <p className="font-medium text-amber-600">Warning: This reward has been claimed {deleteClaimCount} time(s)</p>
                <p className="text-sm text-muted-foreground mt-2">
                  Deleting this reward may affect users who have claimed it. Consider deactivating instead.
                </p>
              </div>
            ) : (
              <p>Are you sure you want to delete "{deleteReward?.title}"? This action cannot be undone.</p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDeleteModal(false)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete}>Delete Anyway</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Sponsorship Modal */}
      <Dialog open={showBulkSponsorModal} onOpenChange={setShowBulkSponsorModal}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Megaphone className="w-5 h-5" /> Add Sponsorship to {selectedIds.size} Rewards
            </DialogTitle>
            <DialogDescription>
              Apply the same sponsor to all selected rewards
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Sponsor Name *</Label>
              <Input
                value={bulkSponsorData.sponsor_name}
                onChange={(e) => setBulkSponsorData({ ...bulkSponsorData, sponsor_name: e.target.value })}
                placeholder="Sponsor name"
              />
            </div>
            
            <div className="space-y-2">
              <Label>Sponsor Logo URL *</Label>
              <Input
                value={bulkSponsorData.sponsor_logo}
                onChange={(e) => setBulkSponsorData({ ...bulkSponsorData, sponsor_logo: e.target.value })}
                placeholder="https://..."
              />
              {bulkSponsorData.sponsor_logo && (
                <div className="mt-2 p-2 bg-muted rounded border">
                  <img
                    src={bulkSponsorData.sponsor_logo}
                    alt="Logo preview"
                    className="h-8 w-auto object-contain"
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = 'none';
                    }}
                  />
                </div>
              )}
            </div>
            
            <div className="space-y-2">
              <Label>Sponsor Link (optional)</Label>
              <Input
                value={bulkSponsorData.sponsor_link}
                onChange={(e) => setBulkSponsorData({ ...bulkSponsorData, sponsor_link: e.target.value })}
                placeholder="https://sponsor-website.com"
              />
            </div>
            
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Start Date *</Label>
                <Input
                  type="date"
                  value={bulkSponsorData.sponsor_start_date}
                  onChange={(e) => setBulkSponsorData({ ...bulkSponsorData, sponsor_start_date: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>End Date *</Label>
                <Input
                  type="date"
                  value={bulkSponsorData.sponsor_end_date}
                  onChange={(e) => setBulkSponsorData({ ...bulkSponsorData, sponsor_end_date: e.target.value })}
                />
              </div>
            </div>
            
            {bulkSponsorData.sponsor_end_date && bulkSponsorData.sponsor_start_date && 
             new Date(bulkSponsorData.sponsor_end_date) < new Date(bulkSponsorData.sponsor_start_date) && (
              <div className="flex items-center gap-2 text-destructive text-sm">
                <AlertTriangle className="w-4 h-4" />
                End date must be after start date
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => {
              setShowBulkSponsorModal(false);
              setBulkSponsorData({
                sponsor_name: '',
                sponsor_logo: '',
                sponsor_link: '',
                sponsor_start_date: '',
                sponsor_end_date: '',
              });
            }}>
              Cancel
            </Button>
            <Button onClick={handleBulkSponsor} disabled={bulkSponsorSaving}>
              {bulkSponsorSaving ? 'Applying...' : `Apply to ${selectedIds.size} Rewards`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Tier Pricing Modal */}
      <BulkTierPricingModal
        open={showBulkTierPricingModal}
        onClose={() => setShowBulkTierPricingModal(false)}
        selectedRewardIds={Array.from(selectedIds)}
        onSuccess={() => {
          loadRewards();
          setSelectedIds(new Set());
        }}
      />

      {/* Preview Modal */}
      <RewardPreviewDialog
        open={showPreviewModal}
        onClose={() => setShowPreviewModal(false)}
        reward={editingReward ? {
          title: formData.title,
          description: formData.description,
          category: formData.category,
          cost: formData.cost,
          stock_quantity: formData.stock_quantity,
          image_url: galleryImages[0]?.url || formData.image_url,
          is_featured: formData.is_featured,
          sponsor_enabled: formData.sponsor_enabled,
          sponsor_name: formData.sponsor_name,
          sponsor_logo: formData.sponsor_logo,
          min_status_tier: formData.min_status_tier,
          status_tier_claims_cost: tierPricingEnabled && tierPricing ? tierPricing as unknown as Record<string, number> : null,
          delivery_method: formData.delivery_method,
          delivery_instructions: formData.delivery_instructions,
        } : null}
        imagePreviews={galleryImages.map(g => g.url)}
      />
    </div>
  );
}
