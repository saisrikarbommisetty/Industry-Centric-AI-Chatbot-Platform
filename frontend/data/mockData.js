// Platform UI Configuration Constants (Industries & Subscription Tiers)

export const INDUSTRIES = [
  { id: 'real-estate', name: 'Real Estate & Property', icon: 'Building2', badgeClass: 'badge-primary', color: '#C85C4A', desc: 'Property discovery, BHK queries, site visits, brochure distribution, project guidance' },
  { id: 'marketing', name: 'Marketing & Creative Agency', icon: 'Sparkles', badgeClass: 'badge-cyan', color: '#2A7E8C', desc: 'Brand identity, website UX, social growth, creative campaigns, client intake' },
  { id: 'education', name: 'Education & Admissions', icon: 'GraduationCap', badgeClass: 'badge-purple', color: '#7C5CB8', desc: 'Admissions, course discovery, fee structures, eligibility, campus inquiries' },
  { id: 'healthcare', name: 'Healthcare & Clinics', icon: 'HeartPulse', badgeClass: 'badge-danger', color: '#C85C4A', desc: 'Doctor appointment booking, clinic timings, department routing' },
  { id: 'hospitality', name: 'Hospitality & Stays', icon: 'Hotel', badgeClass: 'badge-gold', color: '#C99A52', desc: 'Room reservations, concierge, amenities, dining bookings' },
  { id: 'ecommerce', name: 'Retail & Commerce', icon: 'ShoppingBag', badgeClass: 'badge-cyan', color: '#2A7E8C', desc: 'Product lookup, size guidance, return policy, order assistance' },
  { id: 'legal', name: 'Professional Services', icon: 'Scale', badgeClass: 'badge-neutral', color: '#8E867B', desc: 'Client intake, consultation booking, services overview' }
];

export const PRICING_PLANS = [
  {
    id: 'starter',
    name: 'Starter Plan',
    badge: 'Standard',
    priceMonthly: 29,
    priceAnnual: 24,
    description: 'Ideal for single projects or boutique firms.',
    features: [
      '1 Active Assistant',
      'Up to 1,500 Conversations/mo',
      'Knowledge Base Sync (PDF & Web)',
      'Lead Capture & Email Notifications',
      'Standard Website Widget',
      'Email Support'
    ],
    cta: 'Select Starter',
    popular: false
  },
  {
    id: 'growth',
    name: 'Growth Pro',
    badge: 'Recommended',
    priceMonthly: 79,
    priceAnnual: 65,
    description: 'Tailored for growing developers, brands, and multi-project portals.',
    features: [
      '5 Active Industry Assistants',
      'Up to 10,000 Conversations/mo',
      'Full Knowledge Base Sync + Auto-Crawl',
      'Lead Qualification & Webhooks',
      'Bespoke Brand Styling',
      'Rich Project Cards & Brochure Triggers',
      'QR Code & Share Links',
      'Priority Support'
    ],
    cta: 'Current Plan',
    popular: true
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    badge: 'Custom',
    priceMonthly: 249,
    priceAnnual: 199,
    description: 'For enterprises requiring custom setups, dedicated support, and higher volumes.',
    features: [
      'Unlimited Assistants',
      'Unlimited Conversations & Leads',
      'Multi-domain Knowledge Sources',
      'Dedicated Account Manager',
      'Custom SLA & Enterprise Support'
    ],
    cta: 'Contact Sales',
    popular: false
  }
];
