export default function formatCurrency(value){return new Intl.NumberFormat('en-US',{maximumFractionDigits:0}).format(Number(value)||0)+' MMK'}
