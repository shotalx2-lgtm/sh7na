-- SH7NA catalog price refresh (EGP) and payment-limit guard.
-- Sha7nawy's currently configured single-payment maximum is EGP 10,000.
-- Keep higher tiers priced in the catalog but inactive until the gateway limit is raised.
update public.products set price = case id
  when 1 then 25.49
  when 2 then 50.99
  when 3 then 250.00
  when 4 then 509.99
  when 5 then 1274.99
  when 6 then 2549.99
  when 7 then 5099.99
  when 8 then 10199.99
  when 9 then 15299.99
  else price end
where id in (1,2,3,4,5,6,7,8,9);

update public.products set active = false where id in (8,9);
