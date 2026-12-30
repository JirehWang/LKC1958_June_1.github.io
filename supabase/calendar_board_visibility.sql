-- Add nullable show_on_board flags for LKC_ChurchBoard visibility control.
-- Inheritance precedence (highest to lowest):
--   1. public.calendar_events.show_on_board  (true = force show, false = force hide, NULL = inherit type default)
--   2. public.calendar_types.show_on_board   (sub-type -> parent type -> default true)

ALTER TABLE public.calendar_types
  ADD COLUMN IF NOT EXISTS show_on_board boolean DEFAULT NULL;

ALTER TABLE public.calendar_events
  ADD COLUMN IF NOT EXISTS show_on_board boolean DEFAULT NULL;

COMMENT ON COLUMN public.calendar_types.show_on_board IS
  'Default visibility on LKC_ChurchBoard: true = show, false = hide, NULL = inherit parent type (top-level defaults to show).';

COMMENT ON COLUMN public.calendar_events.show_on_board IS
  'Per-event visibility override on LKC_ChurchBoard: true = force show, false = force hide, NULL = inherit calendar_types.show_on_board.';

NOTIFY pgrst, 'reload schema';
