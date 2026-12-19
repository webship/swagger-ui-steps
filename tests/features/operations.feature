@operations
Feature: The operations of the API docs
  As a developer
  I want to find the operations by tag, filter them, open them and share a link to one
  So that I read what an operation takes and answers

  Background:
    Given I am on the API docs

  Scenario: The operations are grouped by tag
    Then the tag "books" should be listed
    And the tag "authors" should be listed
    And the tag "account" should be listed
    And the API docs should list 8 operations
    And the operation "GET /books" should have the summary "List the books"
    And the operation "GET /books-by-year" should be deprecated
    And the operation "GET /books" should not be deprecated

  Scenario: A tag collapses and expands
    When I collapse the tag "books"
    Then the tag "books" should be collapsed
    And the operation "GET /books" should not be listed
    When I expand the tag "books"
    Then the tag "books" should be expanded
    And the operation "GET /books" should be listed

  Scenario: The filter narrows the operations by tag or path
    When I filter the operations by "authors"
    Then the tag "authors" should be listed
    And the tag "books" should not be listed
    And the API docs should list 2 operations
    When I filter the operations by ""
    Then the API docs should list 8 operations

  Scenario: An operation expands and collapses, and sets the deep link
    When I expand the operation "Find a book by its id"
    Then the operation "GET /books/{bookId}" should be expanded
    And the deep link should be "#/books/getBook"
    And the parameter "bookId" should be marked as required
    And the operation "GET /books/{bookId}" should document the response code 404
    When I collapse the operation "GET /books/{bookId}"
    Then the operation "GET /books/{bookId}" should be collapsed

  Scenario: A deep link opens its operation
    Given I am on the API docs at "/#/authors/listAuthorBooks"
    Then the operation "GET /authors/{authorId}/books" should be expanded
    And the operation "GET /authors" should be collapsed

  Scenario: An operation is named by its deep link too
    When I expand the operation "books/addBook"
    Then the operation "POST /books" should be expanded
    And the operation "POST /books" should document the response code 422
