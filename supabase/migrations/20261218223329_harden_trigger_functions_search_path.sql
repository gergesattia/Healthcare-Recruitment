ALTER FUNCTION public.touch_updated_at() SET search_path = '';

REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_auth_user_account() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.log_application_status() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_on_application_events() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_on_invitation_created() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_on_message_created() FROM PUBLIC, anon, authenticated;
