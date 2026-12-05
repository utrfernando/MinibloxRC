import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Heart, Minus, Plus, ShoppingBag, Truck, ShieldCheck, RefreshCcw, Star, ArrowLeft } from 'lucide-react';
import { motion } from 'framer-motion';
import { getProductById, getRelatedProducts } from '../lib/queries';
import { type Product, formatCurrency, hasDiscount } from '../lib/supabase';
import { useCart } from '../contexts/CartContext';
import { useToast } from '../contexts/ToastContext';
import { useSettings } from '../contexts/SettingsContext';
import { primaryImage, effectivePrice } from '../components/ProductCard';
import ProductCard from '../components/ProductCard';
import { ProductImage, Skeleton, EmptyState } from '../components/ui/Feedback';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { ShareButton } from '../components/ShareButton';
import { ProductReviews } from '../components/reviews/ProductReviews';
import { cn } from '../lib/utils';

const ProductDetails: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { addToCart, toggleWishlist, isWishlisted } = useCart();
  const { success } = useToast();
  const { currency, freeDeliveryThreshold, currencySymbol } = useSettings();

  const [product, setProduct] = useState<Product | null>(null);
  const [related, setRelated] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [qty, setQty] = useState(1);
  const [activeImg, setActiveImg] = useState(0);
  const [variantId, setVariantId] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    getProductById(id).then(async p => {
      setProduct(p);
      if (p) {
        setActiveImg(0);
        const vs = [...(p.variants || [])].sort((a, b) => a.sort_order - b.sort_order);
        setVariantId((vs.find(v => v.stock_quantity > 0) || vs[0])?.id ?? null);
        setQty(1);
        const rel = await getRelatedProducts(p);
        setRelated(rel);
      }
      setLoading(false);
    });
  }, [id]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-10 grid grid-cols-1 lg:grid-cols-2 gap-10">
        <Skeleton className="aspect-square rounded-4xl" />
        <div className="space-y-4"><Skeleton className="h-8 w-2/3" /><Skeleton className="h-6 w-1/3" /><Skeleton className="h-24 w-full" /></div>
      </div>
    );
  }

  if (!product) {
    return <EmptyState title="Product not found" message="This product may have been removed or is no longer available." actionLabel="Back to Shop" onAction={() => navigate('/shop')} />;
  }

  const images = [...(product.images || [])].sort((a, b) => a.sort_order - b.sort_order);
  const variants = [...(product.variants || [])].sort((a, b) => a.sort_order - b.sort_order);
  const variant = variants.find(v => v.id === variantId) || null;
  const stock = variant ? variant.stock_quantity : product.stock_quantity;
  const mainImg = (variant?.image_url && activeImg < 0 ? variant.image_url : null) || images[activeImg]?.url || primaryImage(product);
  const price = effectivePrice(product);
  const outOfStock = stock <= 0 || !!product.sold_out_override;
  const lowStock = !product.sold_out_override && stock > 0 && stock <= product.low_stock_threshold;
  const wishlisted = isWishlisted(product.id);
  const discountPct = hasDiscount(product) ? Math.round((1 - (product.discount_price as number) / product.selling_price) * 100) : 0;

  return (
    <div className="max-w-7xl mx-auto px-4 py-4 sm:py-8 pb-28 sm:pb-8">
      <button onClick={() => navigate(-1)} className="inline-flex items-center gap-2 py-2 text-sm font-bold text-ink-500 hover:text-mint-600 mb-2 sm:mb-6 transition">
        <ArrowLeft size={16} /> Back
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-10">
        {/* Gallery */}
        <div>
          <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="product-image-container aspect-square rounded-3xl sm:rounded-[2rem] border border-ink-100 bg-white">
            <ProductImage src={mainImg} alt={product.name} iconClassName="w-28 h-28" className="!object-contain bg-white" />
          </motion.div>
          {images.length > 1 && (
            <div className="flex gap-2 sm:gap-3 mt-3 sm:mt-4 overflow-x-auto pb-2 -mx-4 px-4 sm:mx-0 sm:px-0">
              {images.map((img, i) => (
                <button key={img.id} onClick={() => setActiveImg(i)} className={cn('w-16 h-16 sm:w-20 sm:h-20 shrink-0 rounded-2xl overflow-hidden border-4 transition bg-white', i === activeImg ? 'border-mint-500' : 'border-transparent hover:border-ink-200')}>
                  <ProductImage src={img.url} alt={img.alt_text || product.name} iconClassName="w-8 h-8" className="!object-contain" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Info */}
        <div>
          <div className="flex flex-wrap gap-2 mb-3">
            {product.is_new && <Badge color="lavender">NEW</Badge>}
            {product.is_best_seller && <Badge color="sunshine"><Star size={11} fill="currentColor" /> BEST SELLER</Badge>}
            {product.is_featured && <Badge color="mint">FEATURED</Badge>}
            {product.category && <Badge color="ink">{product.category.name}</Badge>}
          </div>
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-ink-900 break-words">{product.name}</h1>
          {product.sku && <p className="text-sm text-ink-400 font-semibold mt-1">SKU: {product.sku}</p>}

          <div className="mt-3 sm:mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-2xl sm:text-3xl font-extrabold text-ink-900">{formatCurrency(price, currency)}</span>
            {hasDiscount(product) && (
              <>
                <span className="text-lg sm:text-xl text-ink-400 line-through">{formatCurrency(product.selling_price, currency)}</span>
                <Badge color="peach">Save {discountPct}%</Badge>
              </>
            )}
          </div>

          <p className={`mt-2 text-sm font-bold ${outOfStock ? 'text-red-500' : lowStock ? 'text-sunshine-600' : 'text-mint-600'}`}>
            {outOfStock ? 'Out of stock' : lowStock ? `Only ${stock} left${variant ? ' in ' + variant.name : ''} — order soon!` : 'In stock & ready to ship'}
          </p>

          {variants.length > 0 && (
            <div className="mt-5">
              <p className="text-sm font-extrabold text-ink-900 mb-2">Colour: <span className="text-mint-700">{variant?.name}</span></p>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Choose a colour">
                {variants.map(v => {
                  const out = v.stock_quantity <= 0;
                  return (
                    <button key={v.id} type="button" role="radio" aria-checked={v.id === variantId}
                      onClick={() => { setVariantId(v.id); setQty(1); if (v.image_url) setActiveImg(-1); }}
                      className={cn('inline-flex items-center gap-2 rounded-full border-2 px-3.5 py-2 text-sm font-extrabold transition', v.id === variantId ? 'border-mint-500 bg-mint-50 text-mint-800' : 'border-ink-100 bg-white text-ink-700 hover:border-mint-300', out && 'opacity-60')}>
                      {v.color_hex && <span className="h-4 w-4 rounded-full border border-ink-200" style={{ background: v.color_hex }} />}
                      <span className={out ? 'line-through' : ''}>{v.name}</span>
                      {out && <span className="text-xs font-bold text-red-500">Sold out</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {product.description && (
            <p className="mt-5 text-ink-600 leading-relaxed whitespace-pre-line">{product.description}</p>
          )}

          {product.tags?.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-4">
              {product.tags.map(t => <Badge key={t} color="mint">#{t}</Badge>)}
            </div>
          )}

          {/* Qty + actions */}
          <div className="fixed bottom-0 inset-x-0 z-40 flex items-center gap-2 border-t border-ink-100 bg-white/95 backdrop-blur px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:static sm:z-auto sm:mt-7 sm:flex-wrap sm:gap-4 sm:border-0 sm:bg-transparent sm:backdrop-blur-none sm:p-0">
            <div className="inline-flex items-center rounded-full border-2 border-ink-100 overflow-hidden">
              <button onClick={() => setQty(q => Math.max(1, q - 1))} className="px-3 sm:px-4 py-2.5 hover:bg-ink-50 text-ink-700"><Minus size={16} /></button>
              <span className="px-2 sm:px-5 py-2.5 font-extrabold text-ink-900 min-w-[2rem] sm:min-w-[3rem] text-center">{qty}</span>
              <button onClick={() => setQty(q => Math.min(stock, q + 1))} disabled={outOfStock} className="px-3 sm:px-4 py-2.5 hover:bg-ink-50 text-ink-700 disabled:opacity-40"><Plus size={16} /></button>
            </div>
            <Button size="lg" className="flex-1 sm:flex-none !px-3 sm:!px-7 whitespace-nowrap" disabled={outOfStock} onClick={() => { addToCart(product, qty, variant); success(`${product.name}${variant ? ' (' + variant.name + ')' : ''} added to cart`); }}>
              <ShoppingBag size={18} /> Add to Cart
            </Button>
            <button
              onClick={async () => { const added = await toggleWishlist(product); success(added ? 'Saved to wishlist' : 'Removed from wishlist'); }}
              className={cn('p-3 sm:p-3.5 shrink-0 rounded-full border-2 transition active:scale-90', wishlisted ? 'bg-red-500 border-red-500 text-white' : 'border-ink-100 text-ink-500 hover:border-red-300 hover:text-red-400')}
              aria-label="Wishlist"
            >
              <Heart size={20} fill={wishlisted ? 'currentColor' : 'none'} />
            </button>
            <ShareButton productId={product.id} name={product.name} size={20} className="p-3 sm:p-3.5 shrink-0 rounded-full border-2 border-ink-100 text-ink-500 hover:border-mint-300 hover:text-mint-600" />
          </div>

          {/* Perks */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3 mt-6 sm:mt-8">
            {[
              { icon: <Truck size={18} />, t: 'Fast Delivery', d: `Free over ${currencySymbol} ${freeDeliveryThreshold.toLocaleString()}` },
              { icon: <ShieldCheck size={18} />, t: 'Secure Pay', d: 'COD & Bank Transfer' },
              { icon: <RefreshCcw size={18} />, t: 'Easy Returns', d: '7-day policy' },
            ].map((p, i) => (
              <div key={i} className="rounded-3xl bg-white border border-ink-100 p-3 sm:p-4 text-center">
                <div className="w-10 h-10 mx-auto rounded-full bg-mint-50 text-mint-600 flex items-center justify-center mb-2">{p.icon}</div>
                <p className="text-xs font-extrabold text-ink-900">{p.t}</p>
                <p className="text-[11px] text-ink-500">{p.d}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <ProductReviews productId={product.id} />

      {/* Related */}
      {related.length > 0 && (
        <section className="mt-10 sm:mt-16">
          <h2 className="font-display text-2xl font-extrabold text-ink-900 mb-6">You Might Also Like</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
            {related.map((p, i) => <ProductCard key={p.id} product={p} index={i} />)}
          </div>
        </section>
      )}
    </div>
  );
};

export default ProductDetails;
