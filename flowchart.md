```mermaid
%% User flow for The Binder
flowchart TD

    %% Entry point
    Start([User opens website]) --> Landing[Landing page]

    %% Public browsing - no auth required
    Landing -->|View Collections button| PublicCollections[Browse all public collections\nsorted by recently updated / most viewed]
    PublicCollections --> ViewDeck[View a public deck / collection]
    ViewDeck -->|just browsing| PublicCollections
    ViewDeck -->|want to interact| AuthCheck{Logged in?}
    AuthCheck -->|yes| Interact[Comment / favourite]
    AuthCheck -->|no| Login[Login / Sign up page]

    %% Auth flows
    Landing -->|Log in| Login
    Landing -->|Sign up| Signup[Sign up page]
    Landing -->|View pricing| Pricing[Pricing page]

    Signup -->|success| Dashboard[My Dashboard]
    Login -->|success| Dashboard

    %% Upgrade flow
    Pricing -->|Choose premium plan| PricingAuthCheck{Logged in?}
    PricingAuthCheck -->|no — must sign up first| Signup
    PricingAuthCheck -->|yes| Checkout[Stripe checkout]
    Checkout -->|payment success| SubUpdate[Update user subscription]
    SubUpdate --> Dashboard

    %% Dashboard actions
    Dashboard -->|View Collections button| PublicCollections
    Dashboard -->|Manage my collection| SelectTCG{Which TCG?}

    %% TCG selection
    SelectTCG -->|Magic: The Gathering| MyCollection[My Collection]
    SelectTCG -->|Pokémon| MyCollection
    SelectTCG -->|Yu-Gi-Oh| MyCollection

    %% Free vs Premium entry method
    MyCollection --> Tier{Subscription tier?}

    %% Free tier — manual only
    Tier -->|Free| ManualSearch[Manual card search]
    ManualSearch --> SearchBar[Type card name in search bar]
    SearchBar -->|calls| CardAPI[TCG card database API]
    CardAPI --> SearchResults[View search results]
    SearchResults -->|select card| AddCard[Add card to collection]
    AddCard -->|add another| SearchBar

    %% Premium tier — manual or AI bulk
    Tier -->|Premium| EntryMethod{Card entry method?}
    EntryMethod -->|Manual search| ManualSearch
    EntryMethod -->|AI bulk upload| AIUpload[Take or upload a photo\nof cards laid out clearly]
    AIUpload --> ImageAI[AI image recognition\nOpenRouter API]
    ImageAI -->|identify cards| TCGLookup[Look up each card\nin TCG card database API]
    TCGLookup --> AIResults[AI returns list of identified cards]

    %% Per-card review
    AIResults --> ReviewLoop{Review each card}
    ReviewLoop -->|Correct — keep it| AcceptCard[Mark card as accepted]
    ReviewLoop -->|Wrong — skip it| RejectCard[Mark card as rejected]
    AcceptCard --> MoreCards{More cards to review?}
    RejectCard --> MoreCards
    MoreCards -->|yes| ReviewLoop
    MoreCards -->|no| BulkImport[Import all accepted cards at once]
    BulkImport --> AddCard

    %% Collection actions
    AddCard --> CollectionView[View my collection]
    CollectionView --> CollectionActions{What next?}
    CollectionActions -->|View missing cards| MissingCards[Missing cards list]
    CollectionActions -->|Export| ExportCSV[Export CSV for TCGPlayer]
    CollectionActions -->|Account settings| Profile[Profile / account settings]
    CollectionActions -->|Add more cards| SelectTCG
    CollectionActions -->|Go to dashboard| Dashboard

    ExportCSV -->|calls| TCGPlayer[TCGPlayer API]

    %% Admin
    Dashboard -->|Admin role?| AdminDash[Admin dashboard]

    %% Styles
    style Start fill:#ddd,stroke:#333
    style Landing fill:#f9f,stroke:#333,stroke-width:1px
    style Dashboard fill:#9f9,stroke:#333,stroke-width:1px
    style AIUpload fill:#99f,stroke:#333,stroke-width:2px
    style ImageAI fill:#99f,stroke:#333,stroke-width:2px
    style BulkImport fill:#99f,stroke:#333,stroke-width:2px
```
