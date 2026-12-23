import { ShoppingBag, ShoppingBasket, Coffee, Car, Film, Receipt, Heart, Book, CircleDollarSign } from 'lucide-react';
import { getCategoryColor } from '../../utils/finance';

const pickIcon = (category) => {
  const normalized = category?.toLowerCase() || '';
  if (normalized.includes('grocer')) return ShoppingBasket;
  if (normalized.includes('food')) return Coffee;
  if (normalized.includes('transport') || normalized.includes('travel') || normalized.includes('car')) return Car;
  if (normalized.includes('entertain')) return Film;
  if (normalized.includes('shop')) return ShoppingBag;
  if (normalized.includes('bill') || normalized.includes('utilit')) return Receipt;
  if (normalized.includes('health')) return Heart;
  if (normalized.includes('educat')) return Book;
  return CircleDollarSign;
};

export default function CategoryIcon({ category, size = 18 }) {
  const Icon = pickIcon(category);
  return <Icon size={size} aria-hidden="true" />;
}

/** Icon on a tint of the category's own colour, the same colour its bars use in the charts. */
export function CategoryTile({ category, size = 17 }) {
  const color = getCategoryColor(category);
  return (
    <span
      aria-hidden="true"
      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
      style={{ backgroundColor: `${color}33`, color: `color-mix(in srgb, ${color} 65%, white)` }}
    >
      <CategoryIcon category={category} size={size} />
    </span>
  );
}
