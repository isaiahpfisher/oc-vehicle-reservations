```mermaid
erDiagram

    USER ||--o{ SESSION : " "
    USER ||--o{ ROLE : " "
    USER |o--o| DRIVER : " "
    AREA |o--o{ ROLE : " "
    AREA |o--o{ USER : " "
    AREA ||--o{ VEHICLE : " "
    USER ||--o{ VEHICLE_REQUEST : " "
    VEHICLE_TYPE ||--o{ VEHICLE : " "
    VEHICLE_TYPE ||--|{ VEHICLE_TYPE_INSTRUCTIONS : " "
    AREA |o--o{ VEHICLE_TYPE_INSTRUCTIONS : " "
    DESTINATION ||--o{ VEHICLE_REQUEST : " "
    VEHICLE |o--o{ VEHICLE_REQUEST : " "
    AREA ||--o{ VEHICLE_REQUEST : " "
    DRIVER ||--o{ VEHICLE_REQUEST_DRIVER : " "
    VEHICLE_REQUEST ||--o{ VEHICLE_REQUEST_DRIVER : " "
    VEHICLE_REQUEST |o--o{ NOTE : " "
    ISSUE_REPORT |o--o{ NOTE : " "
    MAINTENANCE_NEED |o--o{ NOTE : " "
    USER ||--o{ NOTE : " "
    VEHICLE_REQUEST |o--o{ ISSUE_REPORT : " "
    VEHICLE ||--o{ ISSUE_REPORT : " "
    USER ||--o{ ISSUE_REPORT : " "
    USER |o--o{ ISSUE_REPORT : " "
    ISSUE_REPORT |o--o{ MAINTENANCE_NEED : " "
    USER ||--o{ MAINTENANCE_NEED : " "
    USER |o--o{ MAINTENANCE_NEED : " "
    VEHICLE ||--o{ MAINTENANCE_NEED : " "
    USER ||--o{ SERVICE_LOG : " "
    VEHICLE ||--o{ SERVICE_LOG : " "
    SERVICE_TYPE ||--o{ SERVICE_LOG : " "
    MAINTENANCE_NEED |o--o{ SERVICE_LOG : " "
    USER ||--o{ MILEAGE_LOG : " "
    VEHICLE ||--o{ MILEAGE_LOG : " "
    MILEAGE_LOG ||--o| SERVICE_LOG : " "

    USER {
      int id PK
      string google_sub "unique"
      string first_name
      string last_name
      string email "unique"
      int default_area_id FK "optional"
    }

    SESSION {
      int id PK
      int user_id FK
      string token "unique"
      date expiration_date
    }

    ROLE {
      int id PK
      int user_id FK
      int area_id FK "optional"
      enum role "admin, area_admin, maintenance"
    }

    DRIVER {
      int id PK
      int user_id FK "optional" "unique"
      string first_name
      string last_name
      string phone_number
      string license_state
      date license_expiration_date
      timestamp approved_at optional
      enum status "pending, approved, denied, revoked, former"
    }

    DESTINATION {
      int id PK
      string name
      string address_line_1
      string address_line_2
      string city
      string state
      string zip_code
      boolean is_saved
      int miles_from_campus
    }

    AREA {
      int id PK
      string name
      string logo "url to image"
    }

    VEHICLE_TYPE {
      int id PK
      string name
      enum identifier "VIN, Serial"
    }

    VEHICLE_TYPE_INSTRUCTIONS {
      int id PK
      int vehicle_type_id FK "unique per area_id"
      int area_id FK "optional"
      text content
    }

    VEHICLE {
      int id PK
      int area_id FK
      int vehicle_type_id FK
      string university_id "unique"
      string make
      string model
      int year
      string identifier "unique"
      date purchased_at
      string color
      int passenger_capacity
      string license_plate "unique"
      date license_plate_expiration_date
      enum status "active, retired"
    }

    VEHICLE_REQUEST {
      int id PK
      int user_id FK
      int destination_id FK
      int area_id FK
      int vehicle_id FK "optional"
      text purpose
      date start_date
      date end_date
      boolean all_day
      int number_of_people
      enum status "pending, awaiting_vehicle, reserved, returned, cancelled, denied"
    }

    VEHICLE_REQUEST_DRIVER {
      int id PK
      int driver_id FK
      int vehicle_request_id FK
    }

    NOTE {
      int id PK
      int vehicle_request_id FK "optional"
      int issue_report_id FK "optional"
      int maintenance_need_id FK "optional"
      int author_id FK
      text content
      boolean is_visible
      boolean include_in_email
    }

    ISSUE_REPORT {
      int id PK
      int vehicle_request_id FK "optional"
      int vehicle_id FK
      int author_id FK
      int assignee_id FK "optional"
      enum type "low_gas, dirty, maintenance, other"
      text description
      enum status "pending, resolved, cancelled"
      date resolved_at
    }

    MAINTENANCE_NEED {
      int id PK
      int issue_report_id FK "optional" "unique"
      int author_id FK
      int vehicle_id FK
      int assignee_id FK "optional"
      string title
      text description "optional"
      boolean out_of_service
      enum priority "High, Medium, Low, None"
      enum status "Open, In Progress, Completed, Canceled"
      date resolved_at
    }

    SERVICE_TYPE {
      int id PK
      string name "unique"
      int service_frequency_days
      int service_frequency_miles
    }

    SERVICE_LOG {
      int id PK
      int user_id FK
      int vehicle_id FK
      int service_type_id FK
      int mileage_log_id FK "must log miles at every servicing"
      int maintenance_need_id FK "optional"
      date serviced_at
    }

    MILEAGE_LOG {
      int id PK
      int user_id FK
      int vehicle_id FK
      int odometer_reading
      date recorded_at
    }


```
