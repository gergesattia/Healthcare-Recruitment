-- Allow admin users (protected by specialties_admin_write RLS policy) to delete unused specialties
GRANT DELETE ON public.specialties TO authenticated;
