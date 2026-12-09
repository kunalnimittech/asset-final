// A picture for each module, shown at the top of its section in /api/docs.
// Plain text on purpose: nothing to render, nothing to break, and it reads the
// same in a terminal, a diff and a browser.

export const DIAGRAMS = {
  Users: `
  Sign up, or an admin adds them
            |
            v
      [ Employee ]  <- everybody starts here
            |
   admin sets the role and who they report to
            |
            v
       [ Active ]  --- works normally
            |
   switched off by an admin
            |
            v
     [ Inactive ]  - cannot sign in
                   - every asset goes back to stock
                   - software seats are taken back
                   - the history of who had what stays
                   - switched on again: whatever is still
                     in stock comes back to them
`,

  Permissions: `
   What one person may do:

     their ROLE's default list
            +  given to them        (an admin ticked a box)
            -  taken from them      (an admin unticked one)
            =  what the server allows

   Either change can carry an end date, after which it
   simply stops counting.

   Checked twice:
     the menu hides what they cannot open   (politeness)
     every API call checks again            (the real lock)
`,

  Catalog: `
   CATEGORY  (Electronics, Software)
      |
      +-- SUBCATEGORY  (Laptops, Monitors, Design tools)
             |
             +-- PRODUCT  "Dell Latitude 5440", "Microsoft 365"
                    |
          hardware  |  software
                    |
        one ASSET per item     one LICENCE with many SEATS
`,

  Requests: `
   Employee raises it
        |
        v
   [Submitted] -- with the admin
        |
        +-- admin picks a manager --> [In review] -- with that manager
        |                                   |
        +-- no manager to pick?             |
            the admin handles it ---------->+
                                            |
                        for each line on the request:
                                            |
            +-------------------+-----------+-------------+
            v                   v                         v
      in stock:           not in stock:               not happening:
      hand it over        ask the asset manager       reject, with a reason
            |             (leave a note)                     |
            |                   |                            v
            |                   v                       [Rejected]
            |            [Awaiting stock]
            |                   |
            |        they add it and it goes
            |        straight to the person
            |                   |
            +---------+---------+
                      v
               every line done
                      v
                 [Fulfilled]
`,

  Assets: `
   HARDWARE                           SOFTWARE
   --------                           --------
   [In stock]                         LICENCE: 25 seats bought
       |  handed over                      |
       v                                   v
   [Assigned] -- one person at a time   SEAT -- one per person
       |                                    |
       |  sent for repair                   |  taken back
       v                                    v
   [In repair]                          revoked (the row stays,
       |                                 so the history survives)
       v
   [Retired]

   Every move is written to the asset's history, so a QR
   scan shows everyone who ever had it.
`,

  Complaints: `
   Someone reports a problem (photos or a short video)
            |
            v
        [Open]
            |
   admin decides who fixes it
            |
    +-------+--------------------------+
    |                                  |
  in-house                    outside repair contact
    |                                  |
    |                      is it still under warranty?
    |                                  |
    |                   +--------------+--------------+
    |                   |                             |
    |                 YES                            NO
    |                   |                             |
    |          the brand's own          authorised centre, or
    |          service centre            a local repair shop
    |                   |                             |
    +-------------------+-----------------------------+
                        v
                 [In progress]
                        v
            fixed, with a note saying what was done
                        v
                   [Resolved]
                        v
         the person who raised it agrees
                        v
                    [Closed]

   Not actually fixed?  ->  they reopen it  ->  back to [Open]
`,

  "Repair contacts": `
   Three kinds, and when each is used:

   company      the brand's own service     used while the item
                (Dell, HP, Lenovo...)        is still in warranty

   official     an authorised centre        once the warranty
                                             has ended

   unofficial   a local repair shop         once the warranty
                                             has ended

   None of them can sign in. This is a phone book, kept by
   whoever has "repair.manage" - which can be an office
   person with no other access at all.
`,

  Notifications: `
   Something happens            Who gets told
   -----------------            -------------
   request raised        ->  whoever routes requests
   sent to a manager     ->  that manager
   stock asked for       ->  whoever adds stock
   request fulfilled     ->  the person who asked
   request rejected      ->  the person who asked
   complaint raised      ->  whoever handles complaints
                             + the raiser's manager
   sent for repair       ->  the person who raised it
   complaint resolved    ->  the person who raised it
   complaint reopened    ->  whoever handles complaints

   Nobody is ever told about their own action.

   An admin can also write one themselves ("Send an announcement"
   in the bell): it lands in everybody's bell at once.

   The bell shows unread news. The numbers beside the menu
   are two different things:
     Complaints / Requests  = news you have not opened yet
                              (opening the page clears it)
     Approvals / To review  = work still waiting on you
     Inventory                (only doing it clears it)
`,
};
